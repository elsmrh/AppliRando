import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { resetQueryCache } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase';

const ONBOARDING_KEY = 'balise.onboarding.done';
const setupPendingUserKey = (uid: string) => `balise.setup.pending.${uid}`;
const setupPendingEmailKey = (email: string) => `balise.setup.pending.email.${email.toLowerCase()}`;
const setupDoneUserKey = (uid: string) => `balise.setup.done.${uid}`;

async function resolveNeedsSetup(s: Session | null): Promise<boolean> {
  if (!s) return false;
  const uid = s.user.id;
  const email = s.user.email ?? '';
  const keys = [setupDoneUserKey(uid), setupPendingUserKey(uid)];
  if (email) keys.push(setupPendingEmailKey(email));

  const entries = await AsyncStorage.multiGet(keys).catch(() => []);
  const map = new Map(entries);
  if (map.get(setupDoneUserKey(uid)) === '1') return false;

  const pendingByUid = map.get(setupPendingUserKey(uid)) === '1';
  const pendingByEmail = email ? map.get(setupPendingEmailKey(email)) === '1' : false;
  if (pendingByEmail && !pendingByUid) {
    // Rattache le drapeau post-inscription à l'uid dès la première connexion confirmée.
    await AsyncStorage.setItem(setupPendingUserKey(uid), '1').catch(() => undefined);
  }
  return pendingByUid || pendingByEmail;
}

type SignUpInput = { email: string; password: string; username: string; displayName?: string };
export type SignUpResult = { error: string | null; needsEmailConfirmation: boolean };

type AuthContextValue = {
  /** Faux tant que la session persistée et les drapeaux d'onboarding / setup ne sont pas lus. */
  ready: boolean;
  session: Session | null;
  onboardingDone: boolean;
  /** Vrai uniquement après une inscription tant que la configuration 2 étapes n'est ni terminée ni passée. */
  needsPostSignUpSetup: boolean;
  completePostSignUpSetup: () => Promise<void>;
  /**
   * En mode dev uniquement (__DEV__) quand Confirm email est désactivé sur balise-dev :
   * retient Stack.Protected dans (auth) pour montrer l'écran de confirmation avant d'entrer dans (setup)/(tabs).
   */
  pendingEmailVerificationPreview: { email: string } | null;
  dismissEmailVerificationPreview: () => void;
  completeOnboarding: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (input: SignUpInput) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [onboardingDone, setOnboardingDone] = useState(false);
  const [needsPostSignUpSetup, setNeedsPostSignUpSetup] = useState(false);
  const [pendingEmailVerificationPreview, setPendingEmailVerificationPreview] = useState<{ email: string } | null>(null);

  // Identifiant de l'utilisateur dont le cache est en mémoire (détecte un changement de compte).
  const cachedUserId = useRef<string | null>(null);
  // Armés juste avant signUp / premier signIn pour éviter tout flash vers (tabs) dans onAuthStateChange.
  const pendingSignUpEmailRef = useRef<string | null>(null);
  const pendingSetupRef = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const [{ data }, flag] = await Promise.all([
        supabase.auth.getSession().catch(() => ({ data: { session: null } })),
        AsyncStorage.getItem(ONBOARDING_KEY).catch(() => null),
      ]);
      const setupNeeded = await resolveNeedsSetup(data.session);
      if (!active) return;
      cachedUserId.current = data.session?.user.id ?? null;
      setSession(data.session);
      setOnboardingDone(flag === '1');
      setNeedsPostSignUpSetup(setupNeeded);
      setReady(true);
    })();

    // Aucun appel supabase ici (risque d'interblocage GoTrue) : uniquement de l'état local et du cache.
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      const nextId = next?.user.id ?? null;
      const userChanged = cachedUserId.current !== null && nextId !== cachedUserId.current;
      if (event === 'SIGNED_OUT' || userChanged) {
        setPendingEmailVerificationPreview(null);
        setNeedsPostSignUpSetup(false);
        pendingSignUpEmailRef.current = null;
        pendingSetupRef.current = false;
        void resetQueryCache();
      }
      if (event === 'SIGNED_IN' && next) {
        if (pendingSetupRef.current) {
          setNeedsPostSignUpSetup(true);
          pendingSetupRef.current = false;
          void AsyncStorage.setItem(setupPendingUserKey(next.user.id), '1').catch(() => undefined);
        }
        if (__DEV__ && pendingSignUpEmailRef.current) {
          setPendingEmailVerificationPreview({ email: pendingSignUpEmailRef.current });
          pendingSignUpEmailRef.current = null;
        }
      }
      cachedUserId.current = nextId;
      setSession(next);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const completeOnboarding = useCallback(async () => {
    setOnboardingDone(true);
    await AsyncStorage.setItem(ONBOARDING_KEY, '1').catch(() => undefined);
  }, []);

  const completePostSignUpSetup = useCallback(async () => {
    setNeedsPostSignUpSetup(false);
    const uid = session?.user.id;
    const email = session?.user.email;
    const ops: Promise<unknown>[] = [];
    if (uid) {
      ops.push(AsyncStorage.setItem(setupDoneUserKey(uid), '1'));
      ops.push(AsyncStorage.removeItem(setupPendingUserKey(uid)));
    }
    if (email) {
      ops.push(AsyncStorage.removeItem(setupPendingEmailKey(email)));
    }
    await Promise.all(ops).catch(() => undefined);
  }, [session]);

  const dismissEmailVerificationPreview = useCallback(() => {
    setPendingEmailVerificationPreview(null);
  }, []);

  const signIn = useCallback<AuthContextValue['signIn']>(async (email, password) => {
    const trimmedEmail = email.trim();
    setPendingEmailVerificationPreview(null);
    // Vérifie si cette adresse vient d'être inscrite (première connexion après confirmation e-mail).
    const emailPending = await AsyncStorage.getItem(setupPendingEmailKey(trimmedEmail)).catch(() => null);
    pendingSetupRef.current = emailPending === '1';
    const { data, error } = await supabase.auth.signInWithPassword({ email: trimmedEmail, password });
    if (error) {
      pendingSetupRef.current = false;
      return { error: error.message };
    }
    if (data.session) {
      const needed = await resolveNeedsSetup(data.session);
      setNeedsPostSignUpSetup(needed);
    }
    pendingSetupRef.current = false;
    return { error: null };
  }, []);

  const signUp = useCallback<AuthContextValue['signUp']>(async ({ email, password, username, displayName }) => {
    const trimmedEmail = email.trim();
    pendingSignUpEmailRef.current = __DEV__ ? trimmedEmail : null;
    pendingSetupRef.current = true;
    try {
      // username / display_name sont lus par le trigger handle_new_user pour créer le profil.
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: { data: { username: username.toLowerCase(), display_name: displayName?.trim() || undefined } },
      });
      if (error) {
        pendingSignUpEmailRef.current = null;
        pendingSetupRef.current = false;
        return { error: error.message, needsEmailConfirmation: false };
      }

      const ops: Promise<unknown>[] = [AsyncStorage.setItem(setupPendingEmailKey(trimmedEmail), '1')];
      if (data.user?.id) {
        ops.push(AsyncStorage.setItem(setupPendingUserKey(data.user.id), '1'));
      }
      await Promise.all(ops).catch(() => undefined);

      const hasSession = data.session !== null;
      if (hasSession) {
        setNeedsPostSignUpSetup(true);
        if (__DEV__) {
          setPendingEmailVerificationPreview({ email: trimmedEmail });
        }
      }
      pendingSignUpEmailRef.current = null;
      pendingSetupRef.current = false;
      return { error: null, needsEmailConfirmation: !hasSession };
    } catch (err) {
      pendingSignUpEmailRef.current = null;
      pendingSetupRef.current = false;
      throw err;
    }
  }, []);

  const signOut = useCallback(async () => {
    pendingSignUpEmailRef.current = null;
    pendingSetupRef.current = false;
    setPendingEmailVerificationPreview(null);
    setNeedsPostSignUpSetup(false);
    await supabase.auth.signOut();
    // Déterministe même si l'événement SIGNED_OUT tarde ou si la révocation serveur échoue.
    await resetQueryCache();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      ready,
      session,
      onboardingDone,
      needsPostSignUpSetup,
      completePostSignUpSetup,
      pendingEmailVerificationPreview: __DEV__ ? pendingEmailVerificationPreview : null,
      dismissEmailVerificationPreview,
      completeOnboarding,
      signIn,
      signUp,
      signOut,
    }),
    [
      ready,
      session,
      onboardingDone,
      needsPostSignUpSetup,
      completePostSignUpSetup,
      pendingEmailVerificationPreview,
      dismissEmailVerificationPreview,
      completeOnboarding,
      signIn,
      signUp,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Identifiant de l'utilisateur connecté (null hors session) — clé de tous les caches privés. */
export function useUserId(): string | null {
  return useAuth().session?.user.id ?? null;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>.');
  return ctx;
}

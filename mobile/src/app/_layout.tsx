import '../global.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useGlobalRealtime } from '@/hooks/useGlobalRealtime';
import { queryClient } from '@/lib/queryClient';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Pont léger qui maintient l'abonnement Realtime global tant que la session est authentifiée. */
function RealtimeBridge() {
  useGlobalRealtime();
  return null;
}

/**
 * Garde de navigation (Stack.Protected) :
 *  1. onboarding jamais vu  → (onboarding)
 *  2. onboarding vu, déconnecté → (auth)
 *  3. connecté juste après inscription → (setup) (configuration 2 étapes, 1 seule fois)
 *  4. connecté configuré → (tabs)
 *  5. connecté (setup ou tabs) → pile « gear » (scan / ajout / édition)
 */
function RootNavigator() {
  const { ready, session, onboardingDone, pendingEmailVerificationPreview, needsPostSignUpSetup } = useAuth();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  const signedIn = session !== null;
  const holdAuthForDevPreview = __DEV__ && pendingEmailVerificationPreview !== null;
  const authenticated = signedIn && !holdAuthForDevPreview;
  const inSetup = authenticated && needsPostSignUpSetup;
  const inMainApp = authenticated && !needsPostSignUpSetup;

  return (
    <>
      {authenticated ? <RealtimeBridge /> : null}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={!onboardingDone && !authenticated}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>
        <Stack.Protected guard={onboardingDone && !authenticated}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={inSetup}>
          <Stack.Screen name="(setup)" />
        </Stack.Protected>
        <Stack.Protected guard={inMainApp}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="profile" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="projects" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="friends" options={{ animation: 'slide_from_right' }} />
        </Stack.Protected>
        <Stack.Protected guard={authenticated}>
          <Stack.Screen name="gear" options={{ animation: 'slide_from_right' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

/**
 * Ordre des providers : QueryClient (singleton) > Auth. AuthProvider vide le cache à la
 * déconnexion ; le QueryClientProvider reste monté pour ne pas démonter l'arbre.
 */
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="dark" />
          <RootNavigator />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

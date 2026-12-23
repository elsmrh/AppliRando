import { Link, useRouter } from 'expo-router';
import { AtSign, Camera, Check, ChevronLeft, Lock, Mail, User } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Logo } from '@/components/ui/Logo';
import { TextField, type TextInputHandle } from '@/components/ui/TextField';
import { useUsernameAvailability } from '@/hooks/useUsernameAvailability';
import { haptic } from '@/lib/haptics';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { translateAuthError, validateEmail, validatePassword, validateUsername } from '@/lib/validation';
import { useAuth } from '@/providers/AuthProvider';
import { colors, palette } from '@/theme';

const VERIFY_EMAIL_IMAGE = require('../../../assets/auth/verify-email.png');

type Step = 1 | 2;
type LegalDoc = 'cgu' | 'privacy' | null;

function passwordStrength(pw: string): { level: 0 | 1 | 2 | 3 | 4; label: string; barClass: string } {
  if (!pw) {
    return { level: 0, label: '8 caractères minimum', barClass: 'bg-mineral-200' };
  }
  const longEnough = pw.length >= 8;
  const hasLetter = /[A-Za-z]/.test(pw);
  const hasDigit = /[0-9]/.test(pw);
  const hasMixedCase = /[a-z]/.test(pw) && /[A-Z]/.test(pw);
  const hasSymbol = /[^A-Za-z0-9]/.test(pw);

  if (!longEnough || !hasLetter || !hasDigit) {
    return { level: longEnough ? 2 : 1, label: '8 caractères minimum · Mot de passe faible', barClass: 'bg-danger-500' };
  }
  if (pw.length >= 10 && (hasMixedCase || hasSymbol)) {
    return { level: 4, label: '8 caractères minimum · Mot de passe fort', barClass: 'bg-forest-700' };
  }
  return { level: 3, label: '8 caractères minimum · Mot de passe moyen', barClass: 'bg-amber-400' };
}

function initialsFrom(displayName: string, username: string): string | null {
  const source = displayName.trim() || username.trim();
  if (!source) return null;
  const words = source.split(/[\s_.]+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function BackButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      className="h-11 w-11 items-center justify-center rounded-full bg-surface-raised active:bg-mineral-200"
    >
      <ChevronLeft size={22} color={colors.text} />
    </Pressable>
  );
}

export default function SignUpScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signUp, signOut, pendingEmailVerificationPreview, dismissEmailVerificationPreview } = useAuth();
  const passwordRef = useRef<TextInputHandle>(null);
  const confirmRef = useRef<TextInputHandle>(null);
  const displayNameRef = useRef<TextInputHandle>(null);

  const [step, setStep] = useState<Step>(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');

  const [step1Errors, setStep1Errors] = useState<{ email?: string | null; password?: string | null; confirm?: string | null }>({});
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);
  const [photoDialog, setPhotoDialog] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDoc>(null);

  const availability = useUsernameAvailability(username);
  const strength = passwordStrength(password);
  const passwordValidAndMatching = confirm.length > 0 && confirm === password && validatePassword(password) === null;

  const goBack = () => {
    setFormError(null);
    if (step === 2) {
      setStep(1);
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/sign-in');
  };

  const goStep2 = () => {
    const next = {
      email: validateEmail(email),
      password: validatePassword(password),
      confirm: confirm === password ? null : 'Les mots de passe ne correspondent pas.',
    };
    setStep1Errors(next);
    setFormError(null);
    if (next.email || next.password || next.confirm) {
      haptic.warning();
      return;
    }
    haptic.tap();
    setStep(2);
  };

  const submit = async () => {
    const uErr = validateUsername(username) ?? (availability === 'taken' ? 'Ce pseudo est déjà pris.' : null);
    setUsernameError(uErr);
    setFormError(null);
    if (uErr) {
      haptic.warning();
      return;
    }
    if (!isSupabaseConfigured) {
      setFormError('Supabase non configuré : renseignez mobile/.env.local (voir .env.example).');
      return;
    }

    setLoading(true);
    const result = await signUp({ email, password, username, displayName });
    setLoading(false);

    if (result.error) {
      haptic.warning();
      setFormError(translateAuthError(result.error));
    } else if (result.needsEmailConfirmation) {
      haptic.success();
      setConfirmationSentTo(email.trim());
    } else {
      haptic.success();
    }
  };

  const isDevPreview = __DEV__ && pendingEmailVerificationPreview !== null && confirmationSentTo === null;
  const shownConfirmationEmail = confirmationSentTo ?? (__DEV__ ? pendingEmailVerificationPreview?.email ?? null : null);

  if (shownConfirmationEmail) {
    return (
      <EmailConfirmationView
        email={shownConfirmationEmail}
        isDevPreview={isDevPreview}
        onContinueDev={() => {
          haptic.tap();
          dismissEmailVerificationPreview();
        }}
        onBack={() => {
          if (isDevPreview) {
            void signOut();
          } else {
            setConfirmationSentTo(null);
          }
        }}
        onUseAnother={() => {
          setConfirmationSentTo(null);
          setStep(1);
        }}
        onGoSignIn={() => router.replace('/sign-in')}
      />
    );
  }

  const resolvedUsernameError = usernameError ?? (availability === 'taken' ? 'Ce pseudo est déjà pris.' : null);
  const initials = initialsFrom(displayName, username);

  return (
    <>
      <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
        {/* 1. Barre de navigation fixe tout en haut (hors du conteneur centré) */}
        <View className="w-full max-w-[420px] flex-row items-center justify-between self-center px-6 pb-4 pt-2">
          <View className="w-24 items-start">
            <BackButton label={step === 2 ? "Revenir à l'étape 1" : 'Retour à la connexion'} onPress={goBack} />
          </View>
          <Logo size="sm" />
          <View className="w-24 items-center gap-1.5">
            <View className="rounded-full border border-forest-100 bg-forest-50 px-3 py-1">
              <Text className="text-caption font-bold tabular-nums text-forest-700">Étape {step}/2</Text>
            </View>
            <View className="w-20 flex-row gap-1.5">
              <View className="h-1.5 flex-1 rounded-full bg-forest-700" />
              <View className={`h-1.5 flex-1 rounded-full ${step === 2 ? 'bg-forest-700' : 'bg-mineral-200'}`} />
            </View>
          </View>
        </View>

        {/* 2. Formulaire centré dans l'espace restant en dessous */}
        <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            className="flex-1"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: 'center',
              paddingHorizontal: 24,
              paddingBottom: Math.max(insets.bottom, 20),
            }}
          >
            <View className="w-full max-w-[420px] gap-5 self-center">
              <View className="gap-1">
                <Text accessibilityRole="header" className="text-[26px] font-extrabold leading-[32px] text-content">
                  {step === 1 ? 'Créer un compte' : 'Votre profil randonneur'}
                </Text>
                <Text className="text-body text-content-muted">
                  {step === 1
                    ? 'Commencez avec vos identifiants de connexion.'
                    : 'Choisissez votre photo et votre pseudo pour vos sorties.'}
                </Text>
              </View>

          {step === 1 ? (
            <Card className="gap-4 rounded-3xl p-5">
              <TextField
                label="Adresse e-mail"
                icon={Mail}
                value={email}
                onChangeText={setEmail}
                error={step1Errors.email}
                placeholder="camille@exemple.fr"
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
              />

              <View className="gap-2">
                <TextField
                  ref={passwordRef}
                  label="Mot de passe"
                  icon={Lock}
                  secret
                  value={password}
                  onChangeText={setPassword}
                  error={step1Errors.password}
                  placeholder="••••••••"
                  textContentType="newPassword"
                  autoComplete="password-new"
                  returnKeyType="next"
                  onSubmitEditing={() => confirmRef.current?.focus()}
                />
                {/* Barre de robustesse à 4 segments */}
                <View className="flex-row gap-1.5 pt-1" accessibilityLabel={strength.label}>
                  {[1, 2, 3, 4].map((seg) => (
                    <View
                      key={seg}
                      className={`h-1.5 flex-1 rounded-full ${seg <= strength.level ? strength.barClass : 'bg-mineral-200'}`}
                    />
                  ))}
                </View>
                <Text className="text-caption text-content-muted">{strength.label}</Text>
              </View>

              <TextField
                ref={confirmRef}
                label="Confirmer le mot de passe"
                icon={Lock}
                secret
                value={confirm}
                onChangeText={setConfirm}
                error={step1Errors.confirm}
                tone={passwordValidAndMatching ? 'success' : 'default'}
                rightAccessory={
                  passwordValidAndMatching ? (
                    <View className="h-7 w-7 items-center justify-center rounded-full bg-forest-50">
                      <Check size={15} color={palette.forest[700]} strokeWidth={2.8} />
                    </View>
                  ) : null
                }
                placeholder="••••••••"
                textContentType="newPassword"
                returnKeyType="next"
                onSubmitEditing={goStep2}
              />
            </Card>
          ) : (
            <Card className="gap-5 rounded-3xl p-5">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ajouter une photo de profil (optionnel)"
                onPress={() => {
                  haptic.tap();
                  setPhotoDialog(true);
                }}
                className="items-center gap-2 self-center"
              >
                <View className="relative">
                  <View className="h-24 w-24 items-center justify-center rounded-full border border-forest-100 bg-forest-50">
                    {initials ? (
                      <Text className="text-[28px] font-extrabold text-forest-700">{initials}</Text>
                    ) : (
                      <User size={36} color={palette.forest[700]} strokeWidth={1.8} />
                    )}
                  </View>
                  <View className="absolute bottom-0 right-0 h-9 w-9 items-center justify-center rounded-full border-2 border-surface bg-primary">
                    <Camera size={16} color={palette.mineral[50]} strokeWidth={2.2} />
                  </View>
                </View>
                <Text className="text-caption font-medium text-content-muted">Ajouter une photo (optionnel)</Text>
              </Pressable>

              <TextField
                label="Pseudo"
                icon={AtSign}
                value={username}
                onChangeText={(v) => {
                  setUsernameError(null);
                  setUsername(v.toLowerCase());
                }}
                error={resolvedUsernameError}
                hint={
                  availability === 'available' || availability === 'taken'
                    ? null
                    : 'Visible par vos amis. Minuscules, chiffres, « _ » et « . ».'
                }
                tone={availability === 'available' ? 'success' : 'default'}
                rightAccessory={
                  availability === 'checking' ? (
                    <ActivityIndicator size="small" color={palette.forest[700]} />
                  ) : availability === 'available' ? (
                    <Badge tone="success" icon={Check} label="Disponible" />
                  ) : availability === 'taken' ? (
                    <Badge tone="danger" label="Pris" />
                  ) : null
                }
                placeholder="camille_r"
                maxLength={30}
                textContentType="username"
                autoComplete="username-new"
                returnKeyType="next"
                onSubmitEditing={() => displayNameRef.current?.focus()}
              />

              <TextField
                ref={displayNameRef}
                label="Nom affiché"
                icon={User}
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Camille Roy"
                maxLength={60}
                autoCapitalize="words"
                autoCorrect
                autoComplete="name"
                returnKeyType="go"
                onSubmitEditing={submit}
              />

              {formError ? (
                <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
                  <Text className="text-label text-danger-600">{formError}</Text>
                </View>
              ) : null}
            </Card>
          )}

          <View className="gap-4 pt-1">
            {step === 2 ? (
              <Text className="px-2 text-center text-caption text-content-muted">
                En créant un compte, vous acceptez nos{' '}
                <Text onPress={() => setLegalDoc('cgu')} className="font-bold text-forest-700 underline">
                  CGU
                </Text>{' '}
                et notre{' '}
                <Text onPress={() => setLegalDoc('privacy')} className="font-bold text-forest-700 underline">
                  Politique de confidentialité
                </Text>
                .
              </Text>
            ) : null}

            {step === 1 ? (
              <Button label="Continuer" onPress={goStep2} />
            ) : (
              <Button label="Créer mon compte" loading={loading} onPress={submit} />
            )}

            <View className="flex-row items-center justify-center gap-1">
              <Text className="text-body text-content-muted">Déjà inscrit ?</Text>
              <Link href="/sign-in" replace className="text-body font-bold text-safety-500">
                Se connecter
              </Link>
            </View>
          </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>

      <Dialog
        visible={photoDialog}
        title="Photo de profil"
        icon={Camera}
        confirmLabel="Compris"
        cancelLabel={null}
        onConfirm={() => setPhotoDialog(false)}
        onCancel={() => setPhotoDialog(false)}
      >
        <Text className="text-body text-content-muted">
          L’import de photo de profil sera disponible très prochainement. En attendant, vos initiales sont affichées sur votre
          profil et vos sorties.
        </Text>
      </Dialog>

      <Dialog
        visible={legalDoc !== null}
        title={legalDoc === 'cgu' ? 'Conditions générales d’utilisation' : 'Politique de confidentialité'}
        confirmLabel="Fermer"
        cancelLabel={null}
        onConfirm={() => setLegalDoc(null)}
        onCancel={() => setLegalDoc(null)}
      >
        <Text className="text-body text-content-muted">
          {legalDoc === 'cgu'
            ? 'Balise est destinée à l’organisation de votre matériel et de vos sorties entre amis. Vous restez responsable de la sécurité de vos itinéraires et du matériel que vous emportez sur le terrain.'
            : 'Vos données de profil et votre casier restent sous votre contrôle (visibilité réglable dans Profil). Les images caméra du scanner sont traitées localement sans enregistrement. Vous pouvez supprimer votre compte à tout moment.'}
        </Text>
      </Dialog>
    </>
  );
}

function EmailConfirmationView({
  email,
  isDevPreview,
  onContinueDev,
  onBack,
  onUseAnother,
  onGoSignIn,
}: {
  email: string;
  isDevPreview: boolean;
  onContinueDev: () => void;
  onBack: () => void;
  onUseAnother: () => void;
  onGoSignIn: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const resend = async () => {
    if (resending || cooldown > 0 || !isSupabaseConfigured) return;
    setResending(true);
    setFeedback(null);
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    setResending(false);
    if (error) {
      haptic.warning();
      setFeedback({ tone: 'error', text: translateAuthError(error.message) });
    } else {
      haptic.success();
      setCooldown(60);
      setFeedback({ tone: 'success', text: 'E-mail de confirmation renvoyé ✓' });
    }
  };

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      {/* Barre haute fixe : bouton < toujours ancré en haut */}
      <View className="w-full max-w-[420px] flex-row items-center justify-between gap-3 self-center px-6 pb-4 pt-2">
        <BackButton label="Retour" onPress={onBack} />
        {isDevPreview ? (
          <View className="flex-1 items-end">
            <View className="rounded-full border border-amber-200 bg-amber-100 px-3 py-1">
              <Text numberOfLines={1} className="text-caption font-semibold text-amber-700">
                Mode dev : vérification e-mail désactivée sur balise-dev
              </Text>
            </View>
          </View>
        ) : null}
      </View>

      {/* Contenu centré dans l'espace restant */}
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: 24,
          paddingBottom: Math.max(insets.bottom, 20),
        }}
      >
        <View className="w-full max-w-[420px] gap-6 self-center">
          <View className="items-center gap-4">
            <View className="h-56 w-64 items-center justify-center">
              <Image source={VERIFY_EMAIL_IMAGE} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
            </View>
            <Badge align="center" size="md" tone="success" label="DERNIÈRE ÉTAPE" />
            <Text accessibilityRole="header" className="text-center text-[27px] font-extrabold leading-[32px] text-content">
              Vérifiez votre boîte mail
            </Text>
            <Text className="max-w-sm px-2 text-center text-body text-content-muted">
              Nous avons envoyé un lien de confirmation à <Text className="font-bold text-content">{email}</Text>. Ouvrez-le pour
              activer votre compte.
            </Text>
          </View>

          <View className="gap-3">
        {isDevPreview ? (
          <Button label="Suivant" onPress={onContinueDev} />
        ) : (
          <>
            {feedback ? (
              <View
                accessibilityLiveRegion="polite"
                className={`rounded-field border px-4 py-2.5 ${
                  feedback.tone === 'success' ? 'border-forest-100 bg-forest-50' : 'border-danger-200 bg-danger-100'
                }`}
              >
                <Text
                  className={`text-center text-label ${
                    feedback.tone === 'success' ? 'text-forest-700' : 'text-danger-600'
                  }`}
                >
                  {feedback.text}
                </Text>
              </View>
            ) : null}

            <Button label="Retour à la connexion" onPress={onGoSignIn} />

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: resending || cooldown > 0 }}
              disabled={resending || cooldown > 0}
              onPress={() => {
                haptic.tap();
                void resend();
              }}
              className={`h-14 items-center justify-center rounded-full border border-border bg-surface active:bg-surface-raised ${
                resending || cooldown > 0 ? 'opacity-60' : ''
              }`}
            >
              {resending ? (
                <ActivityIndicator color={palette.forest[700]} />
              ) : (
                <Text className="text-base font-bold tabular-nums text-forest-700">
                  {cooldown > 0 ? `Renvoyer l'e-mail (${cooldown}s)` : "Renvoyer l'e-mail"}
                </Text>
              )}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                haptic.tap();
                onUseAnother();
              }}
              className="min-h-[44px] items-center justify-center"
            >
              <Text className="text-label text-content-muted underline">Utiliser une autre adresse</Text>
            </Pressable>
          </>
        )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

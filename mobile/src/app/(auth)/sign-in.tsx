import { Link } from 'expo-router';
import { Lock, Mail } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Logo } from '@/components/ui/Logo';
import { Screen } from '@/components/ui/Screen';
import { TextField, type TextInputHandle } from '@/components/ui/TextField';
import { isSupabaseConfigured } from '@/lib/supabase';
import { translateAuthError, validateEmail } from '@/lib/validation';
import { useAuth } from '@/providers/AuthProvider';

export default function SignInScreen() {
  const { signIn } = useAuth();
  const passwordRef = useRef<TextInputHandle>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const next = { email: validateEmail(email), password: password ? null : 'Le mot de passe est requis.' };
    setErrors(next);
    setFormError(null);
    if (next.email || next.password) return;
    if (!isSupabaseConfigured) {
      setFormError('Supabase non configuré : renseignez mobile/.env.local (voir .env.example).');
      return;
    }
    setLoading(true);
    const { error } = await signIn(email, password);
    setLoading(false);
    // En cas de succès, la garde de navigation bascule automatiquement vers (tabs).
    if (error) setFormError(translateAuthError(error));
  };

  return (
    <Screen scroll className="justify-center py-6">
      <View className="w-full max-w-[420px] gap-6 self-center">
        <View className="items-center gap-4">
          <Logo size="lg" />
          <View className="items-center gap-1.5 px-2">
            <Text accessibilityRole="header" className="text-center text-[26px] font-extrabold leading-[32px] text-content">
              Bon retour sur le sentier
            </Text>
            <Text className="text-center text-body text-content-muted">
              Connectez-vous pour retrouver votre casier et vos sorties.
            </Text>
          </View>
        </View>

        <Card className="gap-5 rounded-3xl p-5">
          <TextField
            label="Adresse e-mail"
            icon={Mail}
            value={email}
            onChangeText={setEmail}
            error={errors.email}
            placeholder="camille@exemple.fr"
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <TextField
            ref={passwordRef}
            label="Mot de passe"
            icon={Lock}
            secret
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            placeholder="••••••••"
            textContentType="password"
            autoComplete="password"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          {formError ? (
            <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
              <Text className="text-label text-danger-600">{formError}</Text>
            </View>
          ) : null}
        </Card>

        <View className="gap-4">
          <Button label="Se connecter" loading={loading} onPress={submit} />
          <View className="flex-row items-center justify-center gap-1">
            <Text className="text-body text-content-muted">Pas encore de compte ?</Text>
            <Link href="/sign-up" className="text-body font-bold text-safety-500">
              Créer un compte
            </Link>
          </View>
        </View>
      </View>
    </Screen>
  );
}

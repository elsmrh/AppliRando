import { useRouter } from 'expo-router';
import { AtSign, Camera, Check, ChevronLeft, Lock, Mail, Mountain, User } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorState, LoadingState } from '@/components/ui/StateViews';
import { TextField } from '@/components/ui/TextField';
import { usePreferences, useProfile, useUpdatePreferences, useUpdateProfile } from '@/hooks/useProfile';
import { useUsernameAvailability } from '@/hooks/useUsernameAvailability';
import { DataError, errorMessage } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { validateUsername } from '@/lib/validation';
import { useAuth } from '@/providers/AuthProvider';
import { colors, palette } from '@/theme';
import type { ExperienceLevel, Profile, UserPreferences } from '@/types/models';

const LEVEL_OPTIONS: { value: ExperienceLevel; label: string }[] = [
  { value: 'beginner', label: 'Débutant' },
  { value: 'advanced', label: 'Confirmé' },
  { value: 'expert', label: 'Expert' },
];

const COLD_OPTIONS: { offset: number; label: string }[] = [
  { offset: -2, label: 'Peu frileux' },
  { offset: 0, label: 'Normal' },
  { offset: 2, label: 'Frileux' },
];

function initialsFrom(displayName: string, username: string): string {
  const source = displayName.trim() || username.trim();
  const parts = source.split(/[\s_.]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase() || 'B';
}

function normalizeLevel(level: ExperienceLevel): ExperienceLevel {
  return level === 'intermediate' ? 'advanced' : level;
}

function normalizeColdOffset(offset: number): number {
  if (offset < 0) return -2;
  if (offset > 0) return 2;
  return 0;
}

export default function EditProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const profile = useProfile();
  const prefs = usePreferences();

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/profil');
  };

  if (profile.isPending || prefs.isPending) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
        <LoadingState label="Chargement du profil…" />
      </View>
    );
  }

  if (profile.isError || prefs.isError) {
    return (
      <View className="flex-1 bg-background px-6" style={{ paddingTop: insets.top }}>
        <ErrorState
          message={errorMessage(profile.error ?? prefs.error)}
          onRetry={() => {
            void profile.refetch();
            void prefs.refetch();
          }}
        />
      </View>
    );
  }

  return <EditProfileForm profile={profile.data} prefs={prefs.data} onClose={goBack} />;
}

function EditProfileForm({
  profile,
  prefs,
  onClose,
}: {
  profile: Profile;
  prefs: UserPreferences;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const updateProfile = useUpdateProfile();
  const updatePrefs = useUpdatePreferences();

  const [displayName, setDisplayName] = useState(profile.display_name ?? '');
  const [username, setUsername] = useState(profile.username);
  const [level, setLevel] = useState<ExperienceLevel>(() => normalizeLevel(profile.experience_level));
  const [coldOffset, setColdOffset] = useState<number>(() => normalizeColdOffset(prefs.cold_sensitivity_offset_c));
  const [fieldErrors, setFieldErrors] = useState<{ displayName?: string | null; username?: string | null }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoDialog, setPhotoDialog] = useState(false);

  const normalizedUsername = username.trim().toLowerCase();
  const isUnchangedUsername = normalizedUsername === profile.username.toLowerCase();
  const availability = useUsernameAvailability(normalizedUsername, { skip: isUnchangedUsername });

  const resolvedUsernameError =
    fieldErrors.username ?? (!isUnchangedUsername && availability === 'taken' ? 'Ce pseudo est déjà pris.' : null);
  const showUsernameAvailable = !isUnchangedUsername && availability === 'available' && !resolvedUsernameError;

  const save = async () => {
    const trimmedDisplayName = displayName.trim();
    const uErr = isUnchangedUsername
      ? null
      : validateUsername(normalizedUsername) ?? (availability === 'taken' ? 'Ce pseudo est déjà pris.' : null);
    const dErr = trimmedDisplayName.length > 60 ? '60 caractères maximum.' : null;

    setFieldErrors({ displayName: dErr, username: uErr });
    setFormError(null);
    if (dErr || uErr) {
      haptic.warning();
      return;
    }

    setSaving(true);
    try {
      await Promise.all([
        updateProfile.mutateAsync({
          username: normalizedUsername,
          display_name: trimmedDisplayName || null,
          experience_level: level,
        }),
        updatePrefs.mutateAsync({
          cold_sensitivity_offset_c: coldOffset,
        }),
      ]);
      haptic.success();
      onClose();
    } catch (e) {
      haptic.warning();
      if (e instanceof DataError && e.code === 'conflict') {
        setFieldErrors((prev) => ({ ...prev, username: 'Ce pseudo est déjà pris.' }));
      } else {
        setFormError(errorMessage(e));
      }
    } finally {
      setSaving(false);
    }
  };

  const initials = initialsFrom(displayName, normalizedUsername || profile.username);
  const email = session?.user.email ?? '';

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      {/* Header fixe en haut : retour < · Modifier le profil · Annuler */}
      <View className="w-full max-w-[440px] flex-row items-center justify-between self-center px-6 pb-3 pt-2">
        <View className="w-20 items-start">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retour au profil"
            disabled={saving}
            onPress={() => {
              haptic.tap();
              onClose();
            }}
            className="h-11 w-11 items-center justify-center rounded-full border border-border bg-surface active:bg-surface-raised"
          >
            <ChevronLeft size={20} color={colors.text} />
          </Pressable>
        </View>

        <Text accessibilityRole="header" className="text-heading font-extrabold text-content">
          Modifier le profil
        </Text>

        <View className="w-20 items-end">
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            hitSlop={12}
            onPress={() => {
              haptic.tap();
              onClose();
            }}
          >
            <Text className="text-body font-medium text-content-muted">Annuler</Text>
          </Pressable>
        </View>
      </View>

      {/* Contenu scrollable */}
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 24,
            paddingTop: 8,
            paddingBottom: Math.max(insets.bottom, 24) + 12,
          }}
        >
          <View className="w-full max-w-[420px] gap-5 self-center">
            {/* Zone avatar centrée */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Changer la photo de profil"
              onPress={() => {
                haptic.tap();
                setPhotoDialog(true);
              }}
              className="items-center gap-2.5 self-center py-1"
            >
              <View className="relative">
                <View className="h-24 w-24 items-center justify-center rounded-full border border-forest-100 bg-forest-50">
                  <Text className="text-[30px] font-extrabold text-forest-700">{initials}</Text>
                </View>
                <View className="absolute bottom-0 right-0 h-9 w-9 items-center justify-center rounded-full border-2 border-background bg-primary">
                  <Camera size={16} color={palette.mineral[50]} strokeWidth={2.2} />
                </View>
              </View>
              <Text className="text-label font-bold text-forest-700 underline">Changer la photo</Text>
            </Pressable>

            {/* Carte 1 : Informations personnelles */}
            <Card className="gap-4 rounded-3xl p-5">
              <View className="flex-row items-center gap-3">
                <View className="h-10 w-10 items-center justify-center rounded-full bg-forest-50">
                  <User size={20} color={palette.forest[700]} />
                </View>
                <Text accessibilityRole="header" className="text-heading font-extrabold text-content">
                  Informations personnelles
                </Text>
              </View>

              <TextField
                label="Nom affiché"
                icon={User}
                value={displayName}
                onChangeText={(v) => {
                  setFieldErrors((prev) => ({ ...prev, displayName: null }));
                  setDisplayName(v);
                }}
                error={fieldErrors.displayName}
                placeholder="Camille Roy"
                maxLength={60}
                autoCapitalize="words"
                autoCorrect
                autoComplete="name"
              />

              <TextField
                label="Pseudo"
                icon={AtSign}
                value={username}
                onChangeText={(v) => {
                  setFieldErrors((prev) => ({ ...prev, username: null }));
                  setUsername(v.replace(/^@+/, '').toLowerCase());
                }}
                error={resolvedUsernameError}
                tone={showUsernameAvailable ? 'success' : 'default'}
                rightAccessory={
                  !isUnchangedUsername && availability === 'checking' ? (
                    <ActivityIndicator size="small" color={palette.forest[700]} />
                  ) : showUsernameAvailable ? (
                    <Badge tone="success" icon={Check} label="Disponible" />
                  ) : !isUnchangedUsername && availability === 'taken' ? (
                    <Badge tone="danger" label="Pris" />
                  ) : null
                }
                placeholder="camille_r"
                maxLength={30}
                autoCapitalize="none"
                autoCorrect={false}
              />

              <TextField
                label="Adresse e-mail"
                icon={Mail}
                value={email}
                editable={false}
                rightAccessory={<Lock size={18} color={colors.textMuted} />}
                hint="L'adresse e-mail de connexion ne peut pas être modifiée ici."
              />
            </Card>

            {/* Carte 2 : Préférences terrain */}
            <Card className="gap-4 rounded-3xl p-5">
              <View className="flex-row items-center gap-3">
                <View className="h-10 w-10 items-center justify-center rounded-full bg-forest-50">
                  <Mountain size={20} color={palette.forest[700]} />
                </View>
                <Text accessibilityRole="header" className="text-heading font-extrabold text-content">
                  Préférences terrain
                </Text>
              </View>

              <View className="gap-2">
                <Text className="text-label text-content-muted">Niveau</Text>
                <View accessibilityRole="radiogroup" className="flex-row gap-2">
                  {LEVEL_OPTIONS.map((opt) => {
                    const selected = level === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          haptic.select();
                          setLevel(opt.value);
                        }}
                        className={`h-12 flex-1 items-center justify-center rounded-2xl border px-2 ${
                          selected
                            ? 'border-forest-700 bg-forest-700'
                            : 'border-border bg-surface active:bg-surface-raised'
                        }`}
                      >
                        <Text className={`text-label ${selected ? 'font-bold text-mineral-50' : 'text-content'}`}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View className="gap-2 pt-1">
                <Text className="text-label text-content-muted">Sensibilité au froid</Text>
                <View accessibilityRole="radiogroup" className="flex-row gap-2">
                  {COLD_OPTIONS.map((opt) => {
                    const selected = coldOffset === opt.offset;
                    return (
                      <Pressable
                        key={opt.label}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          haptic.select();
                          setColdOffset(opt.offset);
                        }}
                        className={`h-12 flex-1 items-center justify-center rounded-2xl border px-2 ${
                          selected
                            ? 'border-sky-200 bg-sky-100'
                            : 'border-border bg-surface active:bg-surface-raised'
                        }`}
                      >
                        <Text className={`text-label ${selected ? 'font-bold text-sky-700' : 'text-content'}`}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </Card>

            {formError ? (
              <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
                <Text className="text-label text-danger-600">{formError}</Text>
              </View>
            ) : null}

            {/* Bouton bas hors carte */}
            <View className="pt-1">
              <Button label="Enregistrer les modifications" loading={saving} onPress={() => void save()} />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Dialog
        visible={photoDialog}
        title="Import de photo bientôt disponible"
        icon={Camera}
        confirmLabel="Compris"
        cancelLabel={null}
        onConfirm={() => setPhotoDialog(false)}
        onCancel={() => setPhotoDialog(false)}
      >
        <Text className="text-body text-content-muted">
          L’import de photo depuis votre galerie ou l’appareil photo arrive prochainement. Vos initiales identifient votre
          profil jusque-là.
        </Text>
      </Dialog>
    </View>
  );
}

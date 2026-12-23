import { useRouter } from 'expo-router';
import { Calendar, Check, ChevronLeft, Compass, MapPin, Mountain, User, Users } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { memberInitials } from '@/components/projects/MemberAvatarGroup';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TextField } from '@/components/ui/TextField';
import { useAcceptedFriends, useCreateProject } from '@/hooks/useProjects';
import { errorMessage } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { parseOptionalInt } from '@/lib/numbers';
import {
  addDaysIso,
  diffDays,
  isoToFrenchInput,
  parseUserDateInput,
  upcomingWeekendFrench,
} from '@/lib/projectDates';
import { colors, palette } from '@/theme';

type TripMode = 'solo' | 'group';

type FieldErrors = {
  title?: string | null;
  altitude?: string | null;
  startDate?: string | null;
  endDate?: string | null;
};

const DURATION_PRESETS = [
  { days: 1, label: '1 jour' },
  { days: 2, label: 'Week-end (2 j)' },
  { days: 3, label: '3 jours' },
] as const;

export default function NewProjectScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const createProject = useCreateProject();
  const friends = useAcceptedFriends();

  const initialDates = upcomingWeekendFrench();
  const [title, setTitle] = useState('');
  const [locationName, setLocationName] = useState('');
  const [altitude, setAltitude] = useState('');
  const [startDate, setStartDate] = useState(initialDates.startFr);
  const [endDate, setEndDate] = useState(initialDates.endFr);
  const [mode, setMode] = useState<TripMode>('solo');
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/projets');
  };

  const applyDurationPreset = (days: number) => {
    haptic.select();
    const parsedStart = parseUserDateInput(startDate, 'Date de début');
    if (!parsedStart.iso) return;
    const nextEndIso = addDaysIso(parsedStart.iso, Math.max(0, days - 1));
    setEndDate(isoToFrenchInput(nextEndIso));
    setErrors((prev) => ({ ...prev, endDate: null }));
  };

  const toggleFriend = (friendId: string) => {
    haptic.select();
    setSelectedFriends((prev) =>
      prev.includes(friendId) ? prev.filter((id) => id !== friendId) : [...prev, friendId],
    );
  };

  const submit = async () => {
    const trimmedTitle = title.trim();
    const parsedAlt = parseOptionalInt(altitude, 0, 9000, 'Altitude');
    const parsedStart = parseUserDateInput(startDate, 'Date de début');
    const parsedEnd = parseUserDateInput(endDate, 'Date de fin');

    let endErr = parsedEnd.error;
    if (!parsedStart.error && !parsedEnd.error && parsedStart.iso && parsedEnd.iso) {
      if (diffDays(parsedStart.iso, parsedEnd.iso) < 0) {
        endErr = 'La fin doit être égale ou postérieure au début.';
      }
    }

    const nextErrors: FieldErrors = {
      title:
        trimmedTitle.length < 2
          ? 'Donnez un nom d’au moins 2 caractères.'
          : trimmedTitle.length > 120
            ? '120 caractères maximum.'
            : null,
      altitude: parsedAlt.error,
      startDate: parsedStart.error,
      endDate: endErr,
    };

    setErrors(nextErrors);
    setFormError(null);
    if (Object.values(nextErrors).some(Boolean) || !parsedStart.iso || !parsedEnd.iso) {
      haptic.warning();
      return;
    }

    try {
      const created = await createProject.mutateAsync({
        title: trimmedTitle,
        locationName: locationName.trim() || null,
        maxAltitudeM: parsedAlt.value,
        startDate: parsedStart.iso,
        endDate: parsedEnd.iso,
        invitedFriendIds: mode === 'group' ? selectedFriends : [],
      });
      haptic.success();
      router.replace({ pathname: '/projects/[id]', params: { id: created.id } });
    } catch (e) {
      haptic.warning();
      setFormError(errorMessage(e));
    }
  };

  const parsedStartPreview = parseUserDateInput(startDate, '').iso;
  const parsedEndPreview = parseUserDateInput(endDate, '').iso;
  const currentSpanDays =
    parsedStartPreview && parsedEndPreview ? diffDays(parsedStartPreview, parsedEndPreview) + 1 : null;

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      {/* Header fixe : bouton < · Nouveau projet · Annuler */}
      <View className="w-full max-w-[440px] flex-row items-center justify-between self-center px-6 pb-3 pt-2">
        <View className="w-20 items-start">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retour aux projets"
            disabled={createProject.isPending}
            onPress={() => {
              haptic.tap();
              goBack();
            }}
            className="h-11 w-11 items-center justify-center rounded-full border border-border bg-surface active:bg-surface-raised"
          >
            <ChevronLeft size={20} color={colors.text} />
          </Pressable>
        </View>

        <Text accessibilityRole="header" className="text-heading font-extrabold text-content">
          Nouveau projet
        </Text>

        <View className="w-20 items-end">
          <Pressable
            accessibilityRole="button"
            disabled={createProject.isPending}
            hitSlop={12}
            onPress={() => {
              haptic.tap();
              goBack();
            }}
          >
            <Text className="text-body font-medium text-content-muted">Annuler</Text>
          </Pressable>
        </View>
      </View>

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
            <Card className="gap-4 rounded-3xl p-5">
              <TextField
                label="Nom de la sortie"
                icon={Compass}
                value={title}
                onChangeText={(v) => {
                  setErrors((prev) => ({ ...prev, title: null }));
                  setTitle(v);
                }}
                error={errors.title}
                placeholder="Bivouac Lac Blanc"
                maxLength={120}
                autoCapitalize="sentences"
                autoCorrect
              />

              <TextField
                label="Destination / Lieu"
                icon={MapPin}
                value={locationName}
                onChangeText={setLocationName}
                placeholder="Chamonix, Aiguilles Rouges"
                maxLength={120}
                autoCapitalize="words"
                autoCorrect
              />

              <TextField
                label="Altitude maximale estimée"
                icon={Mountain}
                value={altitude}
                onChangeText={(v) => {
                  setErrors((prev) => ({ ...prev, altitude: null }));
                  setAltitude(v);
                }}
                error={errors.altitude}
                suffix="m"
                tabular
                keyboardType="number-pad"
                maxLength={6}
                placeholder="2 352"
              />

              {/* Dates de début et de fin + raccourcis de durée */}
              <View className="gap-2.5">
                <View className="flex-row items-start gap-3">
                  <View className="flex-1">
                    <TextField
                      label="Date de début"
                      icon={Calendar}
                      value={startDate}
                      onChangeText={(v) => {
                        setErrors((prev) => ({ ...prev, startDate: null }));
                        setStartDate(v);
                      }}
                      error={errors.startDate}
                      tabular
                      placeholder="14/06/2027"
                      maxLength={10}
                    />
                  </View>
                  <View className="flex-1">
                    <TextField
                      label="Date de fin"
                      icon={Calendar}
                      value={endDate}
                      onChangeText={(v) => {
                        setErrors((prev) => ({ ...prev, endDate: null }));
                        setEndDate(v);
                      }}
                      error={errors.endDate}
                      tabular
                      placeholder="15/06/2027"
                      maxLength={10}
                    />
                  </View>
                </View>

                <View className="flex-row flex-wrap gap-2">
                  {DURATION_PRESETS.map((preset) => {
                    const active = currentSpanDays === preset.days;
                    return (
                      <Pressable
                        key={preset.days}
                        accessibilityRole="button"
                        onPress={() => applyDurationPreset(preset.days)}
                        className={`rounded-full border px-3 py-1.5 ${
                          active ? 'border-forest-700 bg-forest-50' : 'border-border bg-surface-raised'
                        }`}
                      >
                        <Text className={`text-caption font-semibold ${active ? 'text-forest-700' : 'text-content-muted'}`}>
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Option Solo / Groupe */}
              <View className="gap-2.5 border-t border-border pt-4">
                <Text className="text-label text-content-muted">Participants</Text>
                <View accessibilityRole="radiogroup" className="flex-row gap-2.5">
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ selected: mode === 'solo' }}
                    onPress={() => {
                      haptic.select();
                      setMode('solo');
                    }}
                    className={`h-12 flex-1 flex-row items-center justify-center gap-2 rounded-2xl border ${
                      mode === 'solo'
                        ? 'border-forest-700 bg-forest-700'
                        : 'border-border bg-surface active:bg-surface-raised'
                    }`}
                  >
                    <User size={17} color={mode === 'solo' ? palette.mineral[50] : colors.text} strokeWidth={2.2} />
                    <Text className={`text-label ${mode === 'solo' ? 'font-bold text-mineral-50' : 'text-content'}`}>
                      Solo
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ selected: mode === 'group' }}
                    onPress={() => {
                      haptic.select();
                      setMode('group');
                    }}
                    className={`h-12 flex-1 flex-row items-center justify-center gap-2 rounded-2xl border ${
                      mode === 'group'
                        ? 'border-forest-700 bg-forest-700'
                        : 'border-border bg-surface active:bg-surface-raised'
                    }`}
                  >
                    <Users size={17} color={mode === 'group' ? palette.mineral[50] : colors.text} strokeWidth={2.2} />
                    <Text className={`text-label ${mode === 'group' ? 'font-bold text-mineral-50' : 'text-content'}`}>
                      Groupe
                    </Text>
                  </Pressable>
                </View>

                {mode === 'group' ? (
                  <View className="gap-2 pt-1">
                    {(friends.data ?? []).length > 0 ? (
                      <>
                        <Text className="text-caption text-content-muted">
                          Sélectionnez les amis à inviter pour répartir le sac commun :
                        </Text>
                        <View className="gap-2">
                          {(friends.data ?? []).map((f) => {
                            const selected = selectedFriends.includes(f.id);
                            const name = f.display_name?.trim() || f.username;
                            return (
                              <Pressable
                                key={f.id}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: selected }}
                                onPress={() => toggleFriend(f.id)}
                                className={`min-h-[50px] flex-row items-center justify-between gap-3 rounded-2xl border px-3.5 py-2 ${
                                  selected
                                    ? 'border-forest-700 bg-forest-50'
                                    : 'border-border bg-surface-raised active:bg-mineral-200'
                                }`}
                              >
                                <View className="flex-row items-center gap-3">
                                  <View className="h-9 w-9 items-center justify-center rounded-full bg-surface">
                                    <Text className="text-caption font-extrabold text-forest-700">
                                      {memberInitials(f.display_name, f.username)}
                                    </Text>
                                  </View>
                                  <View>
                                    <Text className="text-label font-bold text-content">{name}</Text>
                                    <Text className="text-caption text-content-muted">@{f.username}</Text>
                                  </View>
                                </View>
                                {selected ? (
                                  <View className="h-6 w-6 items-center justify-center rounded-full bg-forest-700">
                                    <Check size={14} color={palette.mineral[50]} strokeWidth={2.8} />
                                  </View>
                                ) : null}
                              </Pressable>
                            );
                          })}
                        </View>
                      </>
                    ) : (
                      <View className="rounded-2xl border border-forest-100 bg-forest-50 px-3.5 py-3">
                        <Text className="text-caption text-forest-800">
                          Vous pourrez inviter vos co-équipiers dès qu’ils auront rejoint votre liste d’amis, et préparer
                          le sac commun dès maintenant.
                        </Text>
                      </View>
                    )}
                  </View>
                ) : null}
              </View>
            </Card>

            {formError ? (
              <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
                <Text className="text-label text-danger-600">{formError}</Text>
              </View>
            ) : null}

            <View className="pt-1">
              <Button label="Créer le projet" loading={createProject.isPending} onPress={() => void submit()} />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

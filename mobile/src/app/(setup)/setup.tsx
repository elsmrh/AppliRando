import { useFocusEffect, useRouter } from 'expo-router';
import { Check, ChevronLeft, Scale, ScanBarcode, Search, X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Logo } from '@/components/ui/Logo';
import { Stepper } from '@/components/ui/Stepper';
import { SwitchRow } from '@/components/ui/SwitchRow';
import { TextField } from '@/components/ui/TextField';
import { useCategories } from '@/hooks/useCategories';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { BARCODE_UNIQUE_INDEX, useCatalogSearch, useSubmitCatalogItem, type CatalogItem } from '@/hooks/useGearCatalog';
import { useUpdatePreferences, useUpdateProfile } from '@/hooks/useProfile';
import { useAddUserGear } from '@/hooks/useUserGear';
import { DataError, errorMessage } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { formatWeight, parseOptionalDecimal, parseOptionalInt } from '@/lib/numbers';
import { scanHandoff } from '@/lib/scanHandoff';
import { useAuth } from '@/providers/AuthProvider';
import { colors, palette } from '@/theme';
import type { ExperienceLevel } from '@/types/models';

type Step = 1 | 2;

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

function formatCatalogTitle(item: CatalogItem): string {
  const brand = item.brand?.name?.trim();
  if (!brand) return item.name;
  if (item.name.toLowerCase().startsWith(brand.toLowerCase())) return item.name;
  return `${brand} ${item.name}`;
}

export default function PostSignUpSetupScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { completePostSignUpSetup } = useAuth();

  const updateProfile = useUpdateProfile();
  const updatePrefs = useUpdatePreferences();
  const categories = useCategories();
  const submitCatalog = useSubmitCatalogItem();
  const addGear = useAddUserGear();

  const [step, setStep] = useState<Step>(1);

  // --- État Étape 1/2 : Préférences terrain --------------------------------------------------------
  const [level, setLevel] = useState<ExperienceLevel>('advanced');
  const [carryKg, setCarryKg] = useState<number>(12);
  const [coldOffset, setColdOffset] = useState<number>(2);
  const [step1Error, setStep1Error] = useState<string | null>(null);
  const [savingStep1, setSavingStep1] = useState(false);

  // --- État Étape 2/2 : Premier sac ----------------------------------------------------------------
  const [bagName, setBagName] = useState('');
  const [volume, setVolume] = useState('');
  const [weight, setWeight] = useState('');
  const [scannedBarcode, setScannedBarcode] = useState<string | null>(null);
  const [selectedCatalog, setSelectedCatalog] = useState<CatalogItem | null>(null);
  const [createdCatalog, setCreatedCatalog] = useState<CatalogItem | null>(null);
  const [shareWithCommunity, setShareWithCommunity] = useState(true);
  const [bagErrors, setBagErrors] = useState<{ name?: string | null; volume?: string | null; weight?: string | null }>({});
  const [step2Error, setStep2Error] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  // Consomme le résultat éventuel du scanner code-barres au retour sur l'écran.
  useFocusEffect(
    useCallback(() => {
      const payload = scanHandoff.consume();
      if (!payload) return;
      setBagErrors({});
      setStep2Error(null);
      setCreatedCatalog(null);
      if (payload.kind === 'found') {
        const item = payload.item;
        setSelectedCatalog(item);
        setBagName(formatCatalogTitle(item));
        setVolume(item.volume_l !== null ? String(item.volume_l).replace('.', ',') : '');
        setWeight(item.weight_g !== null ? String(item.weight_g) : '');
        setScannedBarcode(item.barcode);
      } else {
        setSelectedCatalog(null);
        setScannedBarcode(payload.barcode);
      }
    }, []),
  );

  const debouncedSearch = useDebouncedValue(bagName, 250);
  const catalogSearch = useCatalogSearch(selectedCatalog ? '' : debouncedSearch);

  const backpackCategoryId = useMemo(() => {
    const list = categories.data ?? [];
    return (
      list.find((c) => c.slug === 'backpack')?.id ??
      list.find((c) => c.slug === 'bags')?.id ??
      list[0]?.id ??
      null
    );
  }, [categories.data]);

  // Suggestions en direct : priorise les sacs à dos, limite à 4 pour rester compact au-dessus du clavier.
  const matches = useMemo(() => {
    if (selectedCatalog || debouncedSearch.trim().length < 2) return [];
    const raw = catalogSearch.data ?? [];
    const sorted = [...raw].sort((a, b) => {
      const aIsBag = a.category?.slug === 'backpack' || a.category?.slug === 'bags' ? 0 : 1;
      const bIsBag = b.category?.slug === 'backpack' || b.category?.slug === 'bags' ? 0 : 1;
      return aIsBag - bIsBag;
    });
    return sorted.slice(0, 4);
  }, [catalogSearch.data, debouncedSearch, selectedCatalog]);

  const skipSetup = async () => {
    haptic.tap();
    await completePostSignUpSetup();
  };

  const saveStep1AndContinue = async () => {
    setStep1Error(null);
    setSavingStep1(true);
    try {
      await Promise.all([
        updateProfile.mutateAsync({ experience_level: level }),
        updatePrefs.mutateAsync({
          default_max_carry_weight_g: carryKg * 1000,
          cold_sensitivity_offset_c: coldOffset,
        }),
      ]);
      haptic.success();
      setStep(2);
    } catch (e) {
      haptic.warning();
      setStep1Error(errorMessage(e));
    } finally {
      setSavingStep1(false);
    }
  };

  const pickCatalogItem = (item: CatalogItem) => {
    haptic.select();
    setSelectedCatalog(item);
    setCreatedCatalog(null);
    setBagName(formatCatalogTitle(item));
    setVolume(item.volume_l !== null ? String(item.volume_l).replace('.', ',') : '');
    setWeight(item.weight_g !== null ? String(item.weight_g) : '');
    if (item.barcode) setScannedBarcode(item.barcode);
    setBagErrors({});
    setStep2Error(null);
  };

  const onChangeBagName = (value: string) => {
    setBagName(value);
    if (selectedCatalog && value.trim() !== formatCatalogTitle(selectedCatalog)) {
      setSelectedCatalog(null);
    }
    if (createdCatalog) setCreatedCatalog(null);
  };

  const finishSetup = async () => {
    const trimmedName = bagName.trim();
    const hasAnyInput = trimmedName.length > 0 || volume.trim().length > 0 || weight.trim().length > 0 || scannedBarcode !== null;

    // Si aucun champ n'est renseigné, on termine directement et on ouvre le casier.
    if (!hasAnyInput) {
      haptic.tap();
      await completePostSignUpSetup();
      return;
    }

    const parsedVol = parseOptionalDecimal(volume, 1, 250, 'Volume');
    const parsedWeight = parseOptionalInt(weight, 0, 50_000, 'Poids à vide');
    const nextErrors = {
      name:
        trimmedName.length < 2
          ? 'Au moins 2 caractères pour le nom du sac.'
          : trimmedName.length > 120
            ? '120 caractères maximum.'
            : null,
      volume: parsedVol.error,
      weight: parsedWeight.error,
    };
    setBagErrors(nextErrors);
    setStep2Error(null);
    if (nextErrors.name || nextErrors.volume || nextErrors.weight) {
      haptic.warning();
      return;
    }

    setFinishing(true);
    try {
      const volumeNote = parsedVol.value !== null ? `Volume : ${String(parsedVol.value).replace('.', ',')} L` : null;

      if (selectedCatalog) {
        const customWeight = parsedWeight.value !== selectedCatalog.weight_g ? parsedWeight.value : null;
        await addGear.mutateAsync({
          catalogItemId: selectedCatalog.id,
          categoryId: selectedCatalog.category_id ?? backpackCategoryId,
          weightG: customWeight,
        });
      } else if (shareWithCommunity && backpackCategoryId !== null) {
        try {
          let item = createdCatalog;
          if (!item) {
            item = await submitCatalog.mutateAsync({
              name: trimmedName,
              categoryId: backpackCategoryId,
              barcode: scannedBarcode,
              weightG: parsedWeight.value,
              volumeL: parsedVol.value,
            });
            setCreatedCatalog(item);
          }
          await addGear.mutateAsync({
            catalogItemId: item.id,
            categoryId: backpackCategoryId,
            weightG: parsedWeight.value,
          });
        } catch (e) {
          // Si le code-barres existe déjà en attente chez un autre membre, on replie proprement sur le casier privé.
          if (e instanceof DataError && e.isUniqueViolation(BARCODE_UNIQUE_INDEX)) {
            await addGear.mutateAsync({
              customName: trimmedName,
              categoryId: backpackCategoryId,
              weightG: parsedWeight.value,
              notes: volumeNote,
            });
          } else {
            throw e;
          }
        }
      } else {
        await addGear.mutateAsync({
          customName: trimmedName,
          categoryId: backpackCategoryId,
          weightG: parsedWeight.value,
          notes: volumeNote,
        });
      }

      haptic.success();
      await completePostSignUpSetup();
    } catch (e) {
      haptic.warning();
      setStep2Error(errorMessage(e));
    } finally {
      setFinishing(false);
    }
  };

  const coldDisplay = coldOffset > 0 ? `+${coldOffset}°C` : `${coldOffset}°C`;

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      {/* 1. Barre de navigation fixe en haut */}
      <View className="w-full max-w-[440px] flex-row items-center justify-between self-center px-6 pb-3 pt-2">
        <View className="flex-1 items-start">
          {step === 1 ? (
            <Logo size="sm" layout="horizontal" />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Revenir aux préférences terrain"
              disabled={finishing}
              onPress={() => {
                haptic.tap();
                setStep2Error(null);
                setStep(1);
              }}
              className="h-11 w-11 items-center justify-center rounded-full bg-surface-raised active:bg-mineral-200"
            >
              <ChevronLeft size={22} color={colors.text} />
            </Pressable>
          )}
        </View>

        <Badge tone="success" size="md" label={`Configuration ${step}/2`} />

        <View className="flex-1 items-end">
          <Pressable
            accessibilityRole="button"
            disabled={savingStep1 || finishing}
            hitSlop={12}
            onPress={() => void skipSetup()}
          >
            <Text className="text-label text-content-muted">Plus tard</Text>
          </Pressable>
        </View>
      </View>

      {/* 2. Contenu centré et scrollable sous la barre fixe */}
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
          {step === 1 ? (
            <View className="w-full max-w-[420px] gap-5 self-center py-2">
              <View className="gap-1">
                <Text accessibilityRole="header" className="text-[26px] font-extrabold leading-[32px] text-content">
                  Préparons votre profil terrain
                </Text>
                <Text className="text-body text-content-muted">
                  Balise adapte ses alertes météo et de poids à votre pratique.
                </Text>
              </View>

              <Card className="gap-6 rounded-3xl p-5">
                {/* Niveau : 3 choix, actif Vert Forêt texte blanc */}
                <View className="gap-2.5">
                  <Text className="text-label text-content-muted">Votre niveau</Text>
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
                              : 'border-border bg-surface-raised active:bg-mineral-200'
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

                {/* Capacité de portage max */}
                <View className="gap-2.5 border-t border-border pt-5">
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="text-label text-content-muted">Capacité de portage max</Text>
                    <Text className="text-body font-extrabold tabular-nums text-content">{carryKg} kg</Text>
                  </View>
                  <Stepper
                    variant="track"
                    value={carryKg}
                    min={4}
                    max={35}
                    step={1}
                    onChange={setCarryKg}
                    decrementLabel="Diminuer la capacité de portage"
                    incrementLabel="Augmenter la capacité de portage"
                  />
                </View>

                {/* Sensibilité au froid : actif bleu ciel pastel */}
                <View className="gap-2.5 border-t border-border pt-5">
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="text-label text-content-muted">Sensibilité au froid</Text>
                    <Text className="text-body font-extrabold tabular-nums text-sky-700">{coldDisplay}</Text>
                  </View>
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
                              : 'border-border bg-surface-raised active:bg-mineral-200'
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

              {step1Error ? (
                <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
                  <Text className="text-label text-danger-600">{step1Error}</Text>
                </View>
              ) : null}

              <View className="pt-1">
                <Button label="Continuer" loading={savingStep1} onPress={() => void saveStep1AndContinue()} />
              </View>
            </View>
          ) : (
            <View className="w-full max-w-[420px] gap-5 self-center py-2">
              <View className="gap-1">
                <Text accessibilityRole="header" className="text-[26px] font-extrabold leading-[32px] text-content">
                  Ajoutez votre sac à dos
                </Text>
                <Text className="text-body text-content-muted">
                  Votre premier équipement pour démarrer votre casier.
                </Text>
              </View>

              <Card className="gap-4 rounded-3xl p-5">
                {/* Bouton bandeau vert sauge clair : scan code-barres */}
                <View className="gap-2">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Scanner le code-barres de mon sac"
                    disabled={finishing}
                    onPress={() => {
                      haptic.tap();
                      router.push({ pathname: '/gear/scan', params: { returnTo: 'setup' } });
                    }}
                    className="h-14 flex-row items-center justify-center gap-2.5 rounded-2xl border border-forest-200 bg-forest-50 px-4 active:bg-forest-100"
                  >
                    <ScanBarcode size={20} color={palette.forest[700]} strokeWidth={2.2} />
                    <Text className="text-label font-bold text-forest-700">Scanner le code-barres de mon sac</Text>
                  </Pressable>

                  {scannedBarcode ? (
                    <View className="flex-row items-center justify-between rounded-xl bg-forest-50/70 px-3 py-1.5">
                      <Text className="text-caption font-semibold tabular-nums text-forest-700">
                        Code scanné : {scannedBarcode} ✓
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Retirer le code-barres scanné"
                        hitSlop={8}
                        onPress={() => setScannedBarcode(null)}
                      >
                        <X size={15} color={palette.forest[700]} />
                      </Pressable>
                    </View>
                  ) : null}
                </View>

                {/* Recherche en direct ou création */}
                <View className="gap-2">
                  <TextField
                    label="Rechercher ou créer un sac"
                    icon={Search}
                    value={bagName}
                    onChangeText={onChangeBagName}
                    error={bagErrors.name}
                    placeholder="Osprey Atmos, Forclaz MT500…"
                    maxLength={120}
                    autoCapitalize="words"
                    autoCorrect={false}
                    rightAccessory={
                      selectedCatalog ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Détacher du modèle communautaire"
                          hitSlop={8}
                          onPress={() => setSelectedCatalog(null)}
                        >
                          <Badge tone="success" icon={Check} label="Communauté" />
                        </Pressable>
                      ) : catalogSearch.isFetching && debouncedSearch.trim().length >= 2 ? (
                        <ActivityIndicator size="small" color={palette.forest[700]} />
                      ) : null
                    }
                  />

                  {matches.length > 0 ? (
                    <View className="gap-1.5 rounded-2xl border border-border bg-surface-raised/60 p-2">
                      {matches.map((item) => {
                        const specs = [
                          item.volume_l !== null ? `${String(item.volume_l).replace('.', ',')} L` : null,
                          item.weight_g !== null ? formatWeight(item.weight_g) : null,
                        ]
                          .filter(Boolean)
                          .join(' · ');

                        return (
                          <Pressable
                            key={item.id}
                            accessibilityRole="button"
                            accessibilityLabel={`Sélectionner ${formatCatalogTitle(item)}`}
                            onPress={() => pickCatalogItem(item)}
                            className="min-h-[52px] flex-row items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2 active:bg-forest-50"
                          >
                            <View className="flex-1 gap-0.5">
                              <Text numberOfLines={1} className="text-label font-bold text-content">
                                {formatCatalogTitle(item)}
                              </Text>
                              {specs ? (
                                <Text className="text-caption tabular-nums text-content-muted">{specs}</Text>
                              ) : null}
                            </View>
                            <Badge tone="success" label="Communauté" />
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </View>

                {/* Volume & Poids à vide côte à côte (icône Scale sur Poids à vide, aucun cadenas) */}
                <View className="flex-row items-start gap-3">
                  <View className="flex-1">
                    <TextField
                      label="Volume"
                      value={volume}
                      onChangeText={setVolume}
                      error={bagErrors.volume}
                      suffix="L"
                      tabular
                      keyboardType="decimal-pad"
                      maxLength={6}
                      placeholder="48"
                    />
                  </View>
                  <View className="flex-1">
                    <TextField
                      label="Poids à vide"
                      icon={Scale}
                      value={weight}
                      onChangeText={setWeight}
                      error={bagErrors.weight}
                      suffix="g"
                      tabular
                      keyboardType="number-pad"
                      maxLength={7}
                      placeholder="1 180"
                    />
                  </View>
                </View>

                {/* Switch partage communautaire activé par défaut */}
                <View className="border-t border-border pt-3">
                  <SwitchRow
                    label="Partager ce modèle avec la communauté"
                    description={
                      selectedCatalog
                        ? 'Ce modèle fait déjà partie du catalogue communautaire'
                        : 'Aide les autres randonneurs à remplir leur sac'
                    }
                    value={selectedCatalog ? true : shareWithCommunity}
                    onValueChange={(v) => {
                      if (!selectedCatalog) setShareWithCommunity(v);
                    }}
                  />
                </View>
              </Card>

              {step2Error ? (
                <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
                  <Text className="text-label text-danger-600">{step2Error}</Text>
                </View>
              ) : null}

              <View className="pt-1">
                <Button
                  label="Terminer et ouvrir mon casier"
                  loading={finishing}
                  onPress={() => void finishSetup()}
                />
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

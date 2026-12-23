import { useLocalSearchParams, useRouter } from 'expo-router';
import { Barcode, Compass, Lock, Package, Scale, Tag, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Screen } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { LoadingState } from '@/components/ui/StateViews';
import { TextField } from '@/components/ui/TextField';
import { useBrandSearch } from '@/hooks/useBrands';
import { useCategoryIndex } from '@/hooks/useCategories';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { BARCODE_UNIQUE_INDEX, useSubmitCatalogItem, type CatalogItem } from '@/hooks/useGearCatalog';
import { useAddUserGear } from '@/hooks/useUserGear';
import { normalizeBarcode } from '@/lib/barcode';
import { DataError, errorMessage } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { parseOptionalInt } from '@/lib/numbers';

type FieldErrors = Partial<Record<'name' | 'category' | 'barcode' | 'weight', string | null>>;
type Mode = 'catalog' | 'private';

export default function NewGearScreen() {
  const params = useLocalSearchParams<{ barcode?: string; name?: string; mode?: string }>();
  const router = useRouter();
  const { index, isPending: categoriesLoading } = useCategoryIndex();
  const submit = useSubmitCatalogItem();
  const addGear = useAddUserGear();

  const [mode, setMode] = useState<Mode>(() => (params.mode === 'private' ? 'private' : 'catalog'));
  const [name, setName] = useState(params.name ?? '');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState(params.barcode ?? '');
  const [weight, setWeight] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [barcodeConflict, setBarcodeConflict] = useState(false);
  // Fiche déjà créée mais ajout au casier échoué : on ne la recrée pas au nouvel essai.
  const [created, setCreated] = useState<CatalogItem | null>(null);

  const debouncedBrand = useDebouncedValue(brand, 250);
  const suggestions = useBrandSearch(debouncedBrand);
  const showSuggestions =
    mode === 'catalog' &&
    !created &&
    brand.trim().length > 0 &&
    (suggestions.data ?? []).some((b) => b.name.toLowerCase() !== brand.trim().toLowerCase());

  const busy = submit.isPending || addGear.isPending;
  const locked = created !== null;
  const isCatalog = mode === 'catalog';

  const switchMode = (nextMode: Mode) => {
    setMode(nextMode);
    setErrors({});
    setFormError(null);
    setBarcodeConflict(false);
  };

  /** Valide le formulaire ; la catégorie n'est exigée que pour une fiche communautaire. */
  const validate = (requireCategory: boolean) => {
    const trimmed = name.trim();
    const rawBarcode = isCatalog ? barcode.trim() : '';
    const normalized = rawBarcode ? normalizeBarcode(rawBarcode) : null;
    const w = parseOptionalInt(weight, 0, 100_000, 'Poids');
    const next: FieldErrors = {
      name: trimmed.length < 2 ? 'Au moins 2 caractères.' : trimmed.length > 120 ? '120 caractères maximum.' : null,
      category: requireCategory && categoryId === null ? 'Choisissez une catégorie.' : null,
      barcode: rawBarcode && !normalized ? 'Code-barres invalide (8 à 14 chiffres).' : null,
      weight: w.error,
    };
    setErrors(next);
    setFormError(null);
    setBarcodeConflict(false);
    if (Object.values(next).some(Boolean)) return null;
    return { name: trimmed, barcode: normalized, weightG: w.value };
  };

  /** Propose la fiche à la modération PUIS l'ajoute au casier (autorisé : la fiche pending est visible de son auteur). */
  const submitToCatalog = async () => {
    const v = validate(true);
    if (!v || categoryId === null) return;
    try {
      let item = created;
      if (!item) {
        item = await submit.mutateAsync({ name: v.name, brandName: brand, categoryId, barcode: v.barcode, weightG: v.weightG });
        setCreated(item);
      }
      await addGear.mutateAsync({ catalogItemId: item.id });
      haptic.success();
      router.dismissTo('/casier');
    } catch (e) {
      haptic.warning();
      if (e instanceof DataError && e.isUniqueViolation(BARCODE_UNIQUE_INDEX)) {
        // Fiche existante mais invisible (en attente chez un autre membre) : on propose le repli casier seul.
        setBarcodeConflict(true);
        setFormError(
          'Une fiche avec ce code-barres existe déjà (probablement en attente de validation par un autre membre). Vous pouvez l’ajouter uniquement à votre casier.',
        );
      } else if (created || submit.isSuccess) {
        setFormError(`La fiche est bien envoyée à la modération, mais son ajout à votre casier a échoué : ${errorMessage(e)}`);
      } else {
        setFormError(errorMessage(e));
      }
    }
  };

  /** Ajout personnel uniquement : aucune fiche communautaire (custom_name, contrainte gear_identity). */
  const addOnly = async () => {
    const v = validate(false);
    if (!v) return;
    try {
      await addGear.mutateAsync({ customName: v.name, categoryId, weightG: v.weightG });
      haptic.success();
      router.dismissTo('/casier');
    } catch (e) {
      haptic.warning();
      setFormError(errorMessage(e));
    }
  };

  return (
    <Screen scroll insetTop={false} extraTop={8} extraBottom={24} className="gap-5">
      {!locked ? (
        <View className="gap-3">
          <SegmentedControl
            accessibilityLabel="Type d'ajout"
            value={mode}
            onChange={switchMode}
            options={[
              { value: 'catalog', label: 'Fiche catalogue', icon: Users },
              { value: 'private', label: 'Casier seul', icon: Lock },
            ]}
          />
          <Card tone={isCatalog ? 'highlight' : 'raised'} className="gap-1">
            <Text className="text-label text-content">
              {isCatalog ? 'Partagé avec la communauté' : 'Privé dans votre casier uniquement'}
            </Text>
            <Text className="text-caption text-content-muted">
              {isCatalog
                ? 'La fiche est vérifiée par la modération et ajoutée à votre casier dès maintenant.'
                : 'Aucune fiche publique n’est créée. Pratique pour du matériel maison ou sans référence.'}
            </Text>
          </Card>
        </View>
      ) : null}

      <Card className="gap-5">
        <SectionHeader icon={Package} title="Identité & poids" />
        <TextField
          label="Nom de l'équipement"
          icon={Tag}
          value={name}
          onChangeText={setName}
          error={errors.name}
          editable={!locked}
          maxLength={120}
          autoCapitalize="sentences"
          autoCorrect
          placeholder="Tente Alpha 2P"
        />

        {isCatalog ? (
          <View className="gap-2">
            <TextField
              label="Marque (facultatif)"
              value={brand}
              onChangeText={setBrand}
              editable={!locked}
              maxLength={80}
              autoCapitalize="words"
              placeholder="Decathlon"
            />
            {showSuggestions ? (
              <View className="flex-row flex-wrap gap-2">
                {(suggestions.data ?? []).map((b) => (
                  <Chip key={b.id} label={b.name} onPress={() => setBrand(b.name)} />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        <TextField
          label="Poids (facultatif)"
          icon={Scale}
          value={weight}
          onChangeText={setWeight}
          error={errors.weight}
          editable={!locked}
          keyboardType="number-pad"
          suffix="g"
          tabular
          maxLength={6}
          placeholder="1850"
        />

        {isCatalog ? (
          <TextField
            label="Code-barres (facultatif)"
            icon={Barcode}
            value={barcode}
            onChangeText={setBarcode}
            error={errors.barcode}
            editable={!locked}
            keyboardType="number-pad"
            tabular
            maxLength={14}
            placeholder="3608419000000"
          />
        ) : null}
      </Card>

      <Card className="gap-4">
        <SectionHeader
          icon={Compass}
          title={isCatalog ? 'Catégorie' : 'Catégorie (facultatif)'}
          subtitle={isCatalog ? 'Obligatoire pour classer la fiche' : 'Pour filtrer votre casier'}
        />
        {categoriesLoading ? (
          <LoadingState label="Chargement des catégories…" />
        ) : (
          <View className="gap-4">
            {index.roots.map((root) => {
              const children = index.childrenOf.get(root.id) ?? [];
              const options = children.length > 0 ? children : [root];
              return (
                <View key={root.id} className="gap-2">
                  {children.length > 0 ? <Text className="text-caption font-semibold text-content-disabled">{root.name}</Text> : null}
                  <View className="flex-row flex-wrap gap-2">
                    {options.map((c) => {
                      const selected = categoryId === c.id;
                      return (
                        <Chip
                          key={c.id}
                          label={c.name}
                          selected={selected}
                          disabled={locked}
                          onPress={() => setCategoryId(!isCatalog && selected ? null : c.id)}
                        />
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        )}
        {errors.category ? (
          <Text accessibilityLiveRegion="polite" className="text-caption font-medium text-danger-500">
            {errors.category}
          </Text>
        ) : null}
      </Card>

      {formError ? (
        <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
          <Text className="text-label text-danger-600">{formError}</Text>
        </View>
      ) : null}

      <View className="gap-3">
        {isCatalog || locked ? (
          <>
            <Button
              label={locked ? "Réessayer l'ajout à mon casier" : barcodeConflict ? 'Réessayer' : 'Proposer au catalogue et ajouter'}
              icon={Users}
              loading={busy && !barcodeConflict}
              disabled={busy}
              onPress={submitToCatalog}
            />
            {barcodeConflict && !locked ? (
              <Button
                label="Ajouter à mon casier uniquement"
                variant="secondary"
                icon={Lock}
                loading={addGear.isPending}
                disabled={busy}
                onPress={addOnly}
              />
            ) : null}
          </>
        ) : (
          <Button label="Ajouter à mon casier" icon={Lock} loading={addGear.isPending} disabled={busy} onPress={addOnly} />
        )}
        <Pressable accessibilityRole="button" className="min-h-[44px] items-center justify-center" disabled={busy} onPress={() => router.back()}>
          <Text className="text-label text-content-muted">Annuler</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

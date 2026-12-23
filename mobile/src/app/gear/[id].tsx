import { useLocalSearchParams, useRouter } from 'expo-router';
import { HandHelping, Heart, NotebookPen, Scale, ShieldCheck, Star, Tag, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryAvatar } from '@/components/gear/CategoryAvatar';
import { ModerationBadge } from '@/components/gear/GearRow';
import { Weight } from '@/components/gear/Weight';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Dialog } from '@/components/ui/Dialog';
import { RatingInput } from '@/components/ui/RatingInput';
import { Screen } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ErrorState, LoadingState } from '@/components/ui/StateViews';
import { Stepper } from '@/components/ui/Stepper';
import { SwitchRow } from '@/components/ui/SwitchRow';
import { TextField } from '@/components/ui/TextField';
import { useCategoryIndex } from '@/hooks/useCategories';
import { useDeleteUserGear, useUpdateUserGear, useUserGearItem, type UserGearPatch, type UserGearRow } from '@/hooks/useUserGear';
import { rootCategoryId } from '@/lib/categories';
import { errorMessage } from '@/lib/errors';
import { CONDITION_LABELS, effectiveCategoryId, gearName } from '@/lib/gear';
import { haptic } from '@/lib/haptics';
import { formatWeight, parseOptionalInt } from '@/lib/numbers';
import type { GearCondition } from '@/types/models';

type Draft = {
  customName: string;
  weight: string;
  quantity: number;
  condition: GearCondition;
  shareable: boolean;
  favorite: boolean;
  rating: number | null;
  comfort: number | null;
  durability: number | null;
  value: number | null;
  review: string;
  notes: string;
};

const toDraft = (g: UserGearRow): Draft => ({
  customName: g.custom_name ?? '',
  weight: g.weight_g === null ? '' : String(g.weight_g),
  quantity: g.quantity,
  condition: g.condition,
  shareable: g.is_shareable,
  favorite: g.is_favorite,
  rating: g.rating,
  comfort: g.rating_comfort,
  durability: g.rating_durability,
  value: g.rating_value,
  review: g.review ?? '',
  notes: g.notes ?? '',
});

const CONDITIONS = Object.keys(CONDITION_LABELS) as GearCondition[];

export default function EditGearScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useUserGearItem(id);

  if (item.isPending) {
    return (
      <Screen insetTop={false}>
        <LoadingState />
      </Screen>
    );
  }
  if (item.isError) {
    return (
      <Screen insetTop={false}>
        <ErrorState message={errorMessage(item.error)} onRetry={() => void item.refetch()} />
      </Screen>
    );
  }
  return <EditForm item={item.data} />;
}

function EditForm({ item }: { item: UserGearRow }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { index } = useCategoryIndex();
  const update = useUpdateUserGear();
  const remove = useDeleteUserGear();

  const [draft, setDraft] = useState<Draft>(() => toDraft(item));
  const [errors, setErrors] = useState<Partial<Record<'name' | 'weight' | 'review', string | null>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const hasCatalog = item.catalog_item_id !== null;
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(item));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const categoryId = effectiveCategoryId(item);
  const categoryName = index.byId.get(categoryId ?? -1)?.name;
  const rootSlug = index.byId.get(rootCategoryId(categoryId, index) ?? -1)?.slug;

  const catalogWeight = item.catalog?.weight_g ?? null;
  const parsedPreview = parseOptionalInt(draft.weight, 0, 100_000, 'Poids');
  const previewUnitG = parsedPreview.error === null ? (parsedPreview.value ?? catalogWeight ?? 0) : 0;

  const save = async () => {
    const name = draft.customName.trim();
    const w = parseOptionalInt(draft.weight, 0, 100_000, 'Poids');
    const next = {
      // Sans fiche catalogue, un nom est obligatoire (contrainte gear_identity en base).
      name: !hasCatalog && name.length === 0 ? 'Le nom est requis.' : name.length > 120 ? '120 caractères maximum.' : null,
      weight: w.error,
      review: draft.review.length > 2000 ? '2000 caractères maximum.' : null,
    };
    setErrors(next);
    setFormError(null);
    if (Object.values(next).some(Boolean)) return;

    const patch: UserGearPatch = {
      custom_name: name || null,
      weight_g: w.value,
      quantity: draft.quantity,
      condition: draft.condition,
      is_shareable: draft.shareable,
      is_favorite: draft.favorite,
      rating: draft.rating,
      rating_comfort: draft.comfort,
      rating_durability: draft.durability,
      rating_value: draft.value,
      review: draft.review.trim() || null,
      notes: draft.notes.trim() || null,
    };
    try {
      await update.mutateAsync({ id: item.id, patch });
      haptic.success();
      router.back();
    } catch (e) {
      haptic.warning();
      setFormError(errorMessage(e));
    }
  };

  const confirmRemoval = async () => {
    try {
      await remove.mutateAsync(item.id);
      haptic.success();
      setConfirmDelete(false);
      router.back();
    } catch {
      haptic.warning();
      /* l'erreur s'affiche dans la modale via remove.error */
    }
  };

  return (
    <View className="flex-1 bg-background">
      <Screen scroll insetTop={false} extraTop={8} extraBottom={dirty ? 120 : 32} className="gap-5">
        {/* En-tête synthétique */}
        <Card className="flex-row items-start gap-4">
          <CategoryAvatar slug={rootSlug} size="lg" />
          <View className="flex-1 gap-1">
            {item.catalog?.brand?.name ? (
              <Text className="text-caption font-semibold uppercase tracking-wider text-forest-500">
                {item.catalog.brand.name}
              </Text>
            ) : null}
            <Text accessibilityRole="header" className="text-title text-content">
              {gearName(item)}
            </Text>
            {categoryName ? <Text className="text-caption text-content-muted">{categoryName}</Text> : null}
            <View className="pt-1">
              <ModerationBadge status={item.catalog?.status} />
            </View>
          </View>
          {previewUnitG > 0 ? (
            <View className="items-end">
              <Weight grams={previewUnitG * draft.quantity} className="text-heading font-extrabold text-content" />
              {draft.quantity > 1 ? (
                <Text className="text-caption tabular-nums text-content-muted">
                  ×{draft.quantity} ({formatWeight(previewUnitG)})
                </Text>
              ) : null}
            </View>
          ) : null}
        </Card>

        {/* Section 1 : Identité & poids */}
        <Card className="gap-5">
          <SectionHeader icon={Scale} title="Identité & poids" />
          <TextField
            label={hasCatalog ? 'Surnom personnel (facultatif)' : 'Nom'}
            icon={Tag}
            value={draft.customName}
            onChangeText={(v) => set('customName', v)}
            error={errors.name}
            maxLength={120}
            autoCapitalize="sentences"
            autoCorrect
          />
          <TextField
            label="Poids réel"
            icon={Scale}
            value={draft.weight}
            onChangeText={(v) => set('weight', v)}
            error={errors.weight}
            hint={
              catalogWeight !== null
                ? `Laissez vide pour utiliser le poids du catalogue (${formatWeight(catalogWeight)}).`
                : 'Pesez-le sur une balance de cuisine pour un total fiable.'
            }
            keyboardType="number-pad"
            suffix="g"
            tabular
            maxLength={6}
            placeholder={catalogWeight !== null ? String(catalogWeight) : '850'}
          />
          <View className="gap-2">
            <Text className="text-label text-content-muted">Quantité</Text>
            <Stepper
              value={draft.quantity}
              min={1}
              max={99}
              onChange={(v) => set('quantity', v)}
              decrementLabel="Diminuer la quantité"
              incrementLabel="Augmenter la quantité"
            />
          </View>
        </Card>

        {/* Section 2 : Statut & prêt */}
        <Card className="gap-5">
          <SectionHeader icon={ShieldCheck} title="Statut & prêt" />
          <View className="gap-2">
            <Text className="text-label text-content-muted">État</Text>
            <View className="flex-row flex-wrap gap-2">
              {CONDITIONS.map((c) => (
                <Chip key={c} label={CONDITION_LABELS[c]} selected={draft.condition === c} onPress={() => set('condition', c)} />
              ))}
            </View>
          </View>
          <View className="border-t border-border pt-2">
            <SwitchRow
              icon={HandHelping}
              label="Prêtable"
              description="Peut intégrer le sac commun d'un projet."
              value={draft.shareable}
              onValueChange={(v) => set('shareable', v)}
            />
            <SwitchRow icon={Heart} label="Favori" value={draft.favorite} onValueChange={(v) => set('favorite', v)} />
          </View>
        </Card>

        {/* Section 3 : Évaluation */}
        <Card className="gap-4">
          <SectionHeader icon={Star} title="Mon évaluation" subtitle="Participe à la note communautaire" />
          <View className="gap-1">
            <RatingInput compact label="Note globale" value={draft.rating} onChange={(v) => set('rating', v)} />
            <View className="h-px bg-border" />
            <RatingInput compact label="Confort" value={draft.comfort} onChange={(v) => set('comfort', v)} />
            <View className="h-px bg-border" />
            <RatingInput compact label="Durabilité" value={draft.durability} onChange={(v) => set('durability', v)} />
            <View className="h-px bg-border" />
            <RatingInput compact label="Qualité-prix" value={draft.value} onChange={(v) => set('value', v)} />
          </View>
          <TextField
            label="Avis"
            value={draft.review}
            onChangeText={(v) => set('review', v)}
            error={errors.review}
            multiline
            maxLength={2000}
            autoCapitalize="sentences"
            autoCorrect
            placeholder="Comment se comporte cet équipement sur le terrain ?"
          />
        </Card>

        {/* Section 4 : Notes privées */}
        <Card className="gap-4">
          <SectionHeader icon={NotebookPen} title="Notes privées" subtitle="Visibles uniquement par vous" />
          <TextField
            label="Notes"
            value={draft.notes}
            onChangeText={(v) => set('notes', v)}
            multiline
            autoCapitalize="sentences"
            autoCorrect
            placeholder="Réglages, réparation à faire, date d'achat…"
          />
        </Card>

        {formError ? (
          <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
            <Text className="text-label text-danger-600">{formError}</Text>
          </View>
        ) : null}

        {/* Suppression */}
        <Button
          label="Supprimer de mon casier"
          variant="dangerOutline"
          shape="rounded"
          icon={Trash2}
          onPress={() => {
            remove.reset();
            haptic.warning();
            setConfirmDelete(true);
          }}
        />
      </Screen>

      {/* Barre d'enregistrement : n'apparaît que s'il y a des modifications */}
      {dirty ? (
        <View
          className="absolute bottom-0 left-0 right-0 gap-2 border-t border-border bg-surface px-6 pt-3"
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <Text className="text-caption font-medium text-safety-500">Modifications non enregistrées</Text>
          <Button label="Enregistrer" loading={update.isPending} onPress={save} />
        </View>
      ) : null}

      <Dialog
        visible={confirmDelete}
        title="Supprimer cet équipement ?"
        confirmLabel="Supprimer"
        destructive
        loading={remove.isPending}
        error={remove.isError ? errorMessage(remove.error) : null}
        onConfirm={confirmRemoval}
        onCancel={() => setConfirmDelete(false)}
      >
        <Text className="text-body text-content-muted">
          « {gearName(item)} » sera retiré de votre casier, ainsi que vos notes et évaluations. Les projets qui l'utilisent conservent
          son nom et son poids.
        </Text>
      </Dialog>
    </View>
  );
}

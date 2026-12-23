import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Clock, PackagePlus, Pencil, Star } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { CategoryAvatar } from '@/components/gear/CategoryAvatar';
import { ModerationBadge } from '@/components/gear/GearRow';
import { Weight } from '@/components/gear/Weight';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { ErrorState, LoadingState } from '@/components/ui/StateViews';
import { useCategoryIndex } from '@/hooks/useCategories';
import { useCatalogItem } from '@/hooks/useGearCatalog';
import { useAddUserGear, useUserGear } from '@/hooks/useUserGear';
import { rootCategoryId } from '@/lib/categories';
import { errorMessage } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { palette } from '@/theme';

function FactRow({ label, value, tabular = false }: { label: string; value: string; tabular?: boolean }) {
  return (
    <View className="flex-row items-center justify-between gap-4 border-b border-border py-3 last:border-b-0">
      <Text className="text-body text-content-muted">{label}</Text>
      <Text className={`flex-1 text-right text-body font-semibold text-content ${tabular ? 'tabular-nums' : ''}`}>{value}</Text>
    </View>
  );
}

export default function CatalogItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { index } = useCategoryIndex();
  const item = useCatalogItem(id);
  const gear = useUserGear();
  const add = useAddUserGear();
  const [error, setError] = useState<string | null>(null);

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

  const data = item.data;
  const owned = gear.data?.find((g) => g.catalog_item_id === data.id);
  const rootSlug = index.byId.get(rootCategoryId(data.category?.id ?? null, index) ?? -1)?.slug;

  const addToLocker = async () => {
    setError(null);
    try {
      await add.mutateAsync({ catalogItemId: data.id });
      haptic.success();
      router.dismissTo('/casier');
    } catch (e) {
      haptic.warning();
      setError(errorMessage(e));
    }
  };

  return (
    <Screen scroll insetTop={false} extraTop={8} extraBottom={24} className="gap-5">
      <Card className="flex-row items-start gap-4">
        <CategoryAvatar slug={rootSlug} size="lg" />
        <View className="flex-1 gap-1">
          {data.brand?.name ? (
            <Text className="text-caption font-semibold uppercase tracking-wider text-forest-500">{data.brand.name}</Text>
          ) : null}
          <Text accessibilityRole="header" className="text-title text-content">
            {data.name}
          </Text>
          <View className="pt-1">
            <ModerationBadge status={data.status} />
          </View>
        </View>
      </Card>

      <Card className="py-1">
        <FactRow label="Catégorie" value={data.category?.name ?? '—'} />
        <View className="flex-row items-center justify-between gap-4 border-b border-border py-3">
          <Text className="text-body text-content-muted">Poids catalogue</Text>
          {data.weight_g !== null ? (
            <Weight grams={data.weight_g} className="text-heading font-extrabold text-content" />
          ) : (
            <Text className="text-body font-semibold text-content-disabled">Non renseigné</Text>
          )}
        </View>
        <FactRow label="Code-barres" value={data.barcode ?? '—'} tabular />
        <View className="flex-row items-center justify-between gap-4 py-3">
          <Text className="text-body text-content-muted">Note communautaire</Text>
          {data.rating_avg !== null ? (
            <View className="flex-row items-center gap-1.5">
              <Star size={16} color={palette.amber[400]} fill={palette.amber[400]} />
              <Text className="text-body font-semibold tabular-nums text-content">
                {data.rating_avg}/5 ({data.rating_count})
              </Text>
            </View>
          ) : (
            <Text className="text-body text-content-disabled">Pas encore notée</Text>
          )}
        </View>
      </Card>

      {data.status === 'pending' ? (
        <Card tone="raised" className="flex-row items-start gap-3">
          <Clock size={20} color={palette.amber[500]} />
          <Text className="flex-1 text-caption text-content-muted">
            Cette fiche est en cours de validation par la modération. Vous pouvez déjà l'ajouter à votre casier.
          </Text>
        </Card>
      ) : null}

      {error ? (
        <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
          <Text className="text-label text-danger-600">{error}</Text>
        </View>
      ) : null}

      {owned ? (
        <View className="gap-3">
          <Card tone="highlight" className="flex-row items-center gap-3">
            <Check size={20} color={palette.forest[700]} strokeWidth={2.5} />
            <Text className="flex-1 text-body font-semibold text-forest-700">Déjà dans votre casier</Text>
          </Card>
          <Button
            label="Modifier mon exemplaire"
            icon={Pencil}
            onPress={() => router.replace({ pathname: '/gear/[id]', params: { id: owned.id } })}
          />
        </View>
      ) : (
        <Button label="Ajouter à mon casier" icon={PackagePlus} loading={add.isPending} disabled={gear.isPending} onPress={addToLocker} />
      )}
    </Screen>
  );
}

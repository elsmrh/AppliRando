import { useRouter } from 'expo-router';
import { ChevronRight, Lock, Search, Star, Users } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Text, View } from 'react-native';

import { CategoryAvatar } from '@/components/gear/CategoryAvatar';
import { ModerationBadge } from '@/components/gear/GearRow';
import { OptionCard } from '@/components/gear/OptionCard';
import { Weight } from '@/components/gear/Weight';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { ErrorState, GearListSkeleton } from '@/components/ui/StateViews';
import { TextField } from '@/components/ui/TextField';
import { useCategoryIndex } from '@/hooks/useCategories';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useCatalogSearch, type CatalogItem } from '@/hooks/useGearCatalog';
import { rootCategoryId } from '@/lib/categories';
import { errorMessage } from '@/lib/errors';
import { colors, palette } from '@/theme';

/** Options de repli, clairement distinctes : fiche publique (modérée) ou simple ligne privée du casier. */
function FallbackOptions({ onCommunity, onPrivate }: { onCommunity: () => void; onPrivate: () => void }) {
  return (
    <View className="gap-3 pt-6">
      <Text accessibilityRole="header" className="text-heading text-content">
        Vous ne trouvez pas votre équipement ?
      </Text>
      <OptionCard
        icon={Users}
        title="Proposer une fiche au catalogue"
        description="Visible de tous après vérification par la modération. Ajoutée à votre casier tout de suite."
        onPress={onCommunity}
      />
      <OptionCard
        icon={Lock}
        title="Ajouter à mon casier uniquement"
        description="Privé : aucune fiche n'est créée dans le catalogue."
        onPress={onPrivate}
      />
    </View>
  );
}

export default function SearchGearScreen() {
  const router = useRouter();
  const { index } = useCategoryIndex();
  const [term, setTerm] = useState('');
  const debounced = useDebouncedValue(term, 300);
  const search = useCatalogSearch(debounced);

  const clean = term.trim();
  const typing = clean !== debounced.trim();
  const tooShort = clean.length < 2;
  const results = search.data ?? [];

  const toNew = (mode: 'catalog' | 'private') => router.push({ pathname: '/gear/new', params: { name: clean, mode } });

  const renderItem = ({ item }: { item: CatalogItem }) => {
    const rootSlug = index.byId.get(rootCategoryId(item.category?.id ?? null, index) ?? -1)?.slug;
    const subtitle = [item.category?.name, item.brand?.name].filter(Boolean).join(' · ');
    return (
      <Card
        accessibilityLabel={[item.name, subtitle].filter(Boolean).join(', ')}
        onPress={() => router.push({ pathname: '/gear/catalog/[id]', params: { id: item.id } })}
        className="min-h-[80px] flex-row items-center gap-3.5 p-3.5"
      >
        <CategoryAvatar slug={rootSlug} />
        <View className="flex-1 gap-1">
          <Text numberOfLines={2} className="text-body font-bold text-content">
            {item.name}
          </Text>
          {subtitle ? (
            <Text numberOfLines={1} className="text-caption text-content-muted">
              {subtitle}
            </Text>
          ) : null}
          <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
            {item.weight_g !== null ? <Weight grams={item.weight_g} className="text-caption font-bold text-content" /> : null}
            {item.rating_avg !== null ? (
              <View className="flex-row items-center gap-1">
                <Star size={12} color={palette.amber[400]} fill={palette.amber[400]} />
                <Text className="text-caption font-semibold tabular-nums text-content-muted">{item.rating_avg}</Text>
              </View>
            ) : null}
            <ModerationBadge status={item.status} />
          </View>
        </View>
        <ChevronRight size={20} color={colors.textDisabled} />
      </Card>
    );
  };

  return (
    <Screen insetTop={false} extraTop={8} className="gap-4">
      <TextField
        label="Nom de l'équipement"
        icon={Search}
        value={term}
        onChangeText={setTerm}
        placeholder="Tente, réchaud, frontale…"
        autoFocus
        autoCorrect={false}
        returnKeyType="search"
      />

      {tooShort ? (
        <View className="items-center gap-3 py-10">
          <View className="h-20 w-20 items-center justify-center rounded-[28px] border border-forest-100 bg-forest-50">
            <Search size={36} color={palette.forest[700]} />
          </View>
          <Text className="text-center text-body text-content-muted">
            Saisissez au moins 2 caractères : marque, modèle ou type de matériel.
          </Text>
        </View>
      ) : typing || search.isFetching ? (
        <GearListSkeleton count={3} />
      ) : search.isError ? (
        <ErrorState message={errorMessage(search.error)} onRetry={() => void search.refetch()} />
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerClassName="gap-3 pb-8"
          ListHeaderComponent={
            results.length > 0 ? (
              <Text accessibilityLiveRegion="polite" className="pb-1 text-label text-content-muted">
                {results.length} {results.length > 1 ? 'résultats' : 'résultat'}
              </Text>
            ) : undefined
          }
          ListEmptyComponent={
            <Card tone="raised">
              <Text accessibilityLiveRegion="polite" className="text-body text-content">
                Aucune fiche ne correspond à « {clean} ».
              </Text>
            </Card>
          }
          renderItem={renderItem}
          ListFooterComponent={<FallbackOptions onCommunity={() => toNew('catalog')} onPrivate={() => toNew('private')} />}
        />
      )}
    </Screen>
  );
}

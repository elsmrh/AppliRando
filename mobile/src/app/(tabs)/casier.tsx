import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { ArrowRight, Backpack, Check, Plus, RefreshCw, Sparkles } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { CategoryMiniIcon } from '@/components/gear/CategoryAvatar';
import { GearRow } from '@/components/gear/GearRow';
import { Weight } from '@/components/gear/Weight';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Dialog } from '@/components/ui/Dialog';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState, GearListSkeleton } from '@/components/ui/StateViews';
import { useCategoryIndex } from '@/hooks/useCategories';
import { useUserGear, type UserGearRow } from '@/hooks/useUserGear';
import { rootCategoryId } from '@/lib/categories';
import { errorMessage } from '@/lib/errors';
import { effectiveCategoryId, extractGearVolume, gearName, isBackpackGear, lineWeightG, unitWeightG } from '@/lib/gear';
import { haptic } from '@/lib/haptics';
import { formatGrams } from '@/lib/numbers';
import { useUserId } from '@/providers/AuthProvider';
import { colors, palette } from '@/theme';

/** Identifiant de pastille pour « Sans catégorie » (les vrais id de catégories sont > 0). */
const UNCATEGORISED = 0;

/** Couleurs Outdoor Lumineux de la barre de répartition des 3 principales catégories (+ reliquat). */
const SEGMENT_COLORS = ['#1B4332', '#86EFAC', '#7DD3FC'] as const;
const REMAINDER_COLOR = '#D2D9CF';

const SHORT_CATEGORY_NAMES: Record<string, string> = {
  shelter: 'Bivouac',
  clothing: 'Vêtements',
  kitchen: 'Cuisine',
  navigation: 'Navigation',
  safety: 'Sécurité',
  bags: 'Portage',
  food: 'Nourriture',
  misc: 'Divers',
};

const activeBagStorageKey = (uid: string) => `balise.activeBag.${uid}`;

function Header({ onAdd }: { onAdd: () => void }) {
  return (
    <View className="flex-row items-center justify-between pt-2">
      <Text accessibilityRole="header" className="text-title text-content">
        Mon casier
      </Text>
      <Button
        label="Ajouter"
        icon={Plus}
        size="sm"
        shape="pill"
        accessibilityLabel="Ajouter un équipement"
        onPress={onAdd}
      />
    </View>
  );
}

function CommunityBanner({ onContribute }: { onContribute: () => void }) {
  return (
    <View className="mt-2 gap-2 rounded-3xl border border-forest-100 bg-forest-50 p-5">
      <View className="flex-row items-start gap-3">
        <View className="h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-surface">
          <Sparkles size={18} color={palette.forest[700]} />
        </View>
        <View className="flex-1 gap-1.5">
          <Text className="text-body font-semibold text-forest-800">
            Un équipement manque ? Ajoutez-le pour aider la communauté
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Contribuer au catalogue communautaire"
            hitSlop={8}
            onPress={() => {
              haptic.tap();
              onContribute();
            }}
            className="flex-row items-center gap-1 self-start py-0.5"
          >
            <Text className="text-label font-extrabold text-forest-700">Contribuer au catalogue</Text>
            <ArrowRight size={15} color={palette.forest[700]} strokeWidth={2.4} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export default function CasierScreen() {
  const router = useRouter();
  const userId = useUserId();
  const gear = useUserGear();
  const { index } = useCategoryIndex();
  const [filter, setFilter] = useState<number | null>(null);
  const [selectedBagId, setSelectedBagId] = useState<string | null>(null);
  const [bagPickerOpen, setBagPickerOpen] = useState(false);

  // Charge le sac actif choisi par l'utilisateur (callback asynchrone uniquement).
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void AsyncStorage.getItem(activeBagStorageKey(userId))
      .then((stored) => {
        if (!cancelled && stored) setSelectedBagId(stored);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const items = gear.data;
  const rootOf = useCallback(
    (g: UserGearRow) => rootCategoryId(effectiveCategoryId(g), index) ?? UNCATEGORISED,
    [index],
  );

  const backpacks = useMemo(
    () => (items ?? []).filter((g) => isBackpackGear(g, index.byId)),
    [items, index.byId],
  );

  const activeBag = useMemo(
    () => backpacks.find((b) => b.id === selectedBagId) ?? backpacks[0] ?? null,
    [backpacks, selectedBagId],
  );

  const chooseBag = async (bagId: string) => {
    haptic.select();
    setSelectedBagId(bagId);
    setBagPickerOpen(false);
    if (userId) {
      await AsyncStorage.setItem(activeBagStorageKey(userId), bagId).catch(() => undefined);
    }
  };

  const counts = useMemo(() => {
    const m = new Map<number, number>();
    for (const g of items ?? []) {
      const k = rootOf(g);
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  }, [items, rootOf]);

  const chips = useMemo(() => {
    const list = index.roots
      .filter((r) => counts.has(r.id))
      .map((r) => ({ id: r.id, label: SHORT_CATEGORY_NAMES[r.slug] ?? r.name, slug: r.slug, count: counts.get(r.id) ?? 0 }));
    if (counts.has(UNCATEGORISED)) {
      list.push({ id: UNCATEGORISED, label: 'Autres', slug: 'misc', count: counts.get(UNCATEGORISED) ?? 0 });
    }
    return list;
  }, [counts, index]);

  // Si la dernière pièce d'une catégorie filtrée est supprimée, on retombe sur « Tout ».
  const active = filter !== null && chips.some((c) => c.id === filter) ? filter : null;
  const activeLabel = chips.find((c) => c.id === active)?.label;
  const visible = useMemo(
    () => (items ?? []).filter((g) => active === null || rootOf(g) === active),
    [items, active, rootOf],
  );

  const lockerTotalG = useMemo(() => (items ?? []).reduce((sum, g) => sum + lineWeightG(g), 0), [items]);
  const visibleTotalG = useMemo(() => visible.reduce((sum, g) => sum + lineWeightG(g), 0), [visible]);
  const unweighed = useMemo(() => (items ?? []).filter((g) => unitWeightG(g) === 0).length, [items]);

  // Répartition dynamique par grandes catégories sur l'ensemble du casier pesé.
  const breakdown = useMemo(() => {
    const byCat = new Map<number, number>();
    for (const g of items ?? []) {
      const w = lineWeightG(g);
      if (w <= 0) continue;
      const k = rootOf(g);
      byCat.set(k, (byCat.get(k) ?? 0) + w);
    }
    const sorted = Array.from(byCat.entries())
      .map(([catId, grams]) => {
        const root = index.byId.get(catId);
        const label = root ? (SHORT_CATEGORY_NAMES[root.slug] ?? root.name) : 'Autres';
        return { catId, label, grams };
      })
      .sort((a, b) => b.grams - a.grams);

    const top3 = sorted.slice(0, 3).map((entry, idx) => ({
      ...entry,
      color: SEGMENT_COLORS[idx] ?? SEGMENT_COLORS[2],
    }));
    const remainderG = sorted.slice(3).reduce((sum, entry) => sum + entry.grams, 0);
    return { top3, remainderG };
  }, [items, rootOf, index.byId]);

  const goAdd = () => router.push('/gear/add');
  const goContribute = () => router.push({ pathname: '/gear/new', params: { mode: 'catalog' } });

  const activeBagVolume = activeBag ? extractGearVolume(activeBag) : null;
  const shownTotalG = active !== null ? visibleTotalG : lockerTotalG;
  const shownCount = active !== null ? visible.length : (items?.length ?? 0);

  let body: ReactNode;
  if (gear.isPending) {
    body = (
      <Screen insetBottom={false} extraBottom={28}>
        <View className="gap-4 pt-2">
          <Header onAdd={goAdd} />
          <GearListSkeleton />
        </View>
      </Screen>
    );
  } else if (gear.isError) {
    body = (
      <Screen insetBottom={false} extraBottom={28}>
        <ErrorState message={errorMessage(gear.error)} onRetry={() => void gear.refetch()} />
      </Screen>
    );
  } else if (items && items.length === 0) {
    body = (
      <Screen scroll insetBottom={false} extraBottom={28} className="gap-5">
        <Header onAdd={goAdd} />
        <EmptyState
          icon={Backpack}
          title="Votre casier est vide"
          message="Ajoutez votre sac à dos et votre matériel par scan code-barres ou recherche communautaire."
          actionLabel="Ajouter un équipement"
          onAction={goAdd}
        />
        <CommunityBanner onContribute={goContribute} />
      </Screen>
    );
  } else {
    body = (
      <Screen insetBottom={false}>
        <FlatList
          data={visible}
          keyExtractor={(g) => g.id}
          contentContainerClassName="gap-3 pb-10"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={gear.isRefetching}
              onRefresh={() => void gear.refetch()}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListHeaderComponent={
            <View className="gap-4 pb-1 pt-2">
              <Header onAdd={goAdd} />

              {/* Carte résumé du sac actif (blanche rounded-3xl, bordure fine #E6EAE4) */}
              <Card className="gap-4 rounded-3xl p-5">
                {/* En-tête : icône sac à dos + nom du sac principal + volume */}
                <View className="flex-row items-center gap-3">
                  <View className="h-11 w-11 items-center justify-center rounded-2xl border border-forest-100 bg-forest-50">
                    <Backpack size={22} color={palette.forest[700]} strokeWidth={2} />
                  </View>
                  <View className="flex-1">
                    <Text numberOfLines={1} className="text-heading font-extrabold text-content">
                      {activeBag ? gearName(activeBag) : 'Mon casier'}
                    </Text>
                    {activeBag?.catalog?.brand?.name ? (
                      <Text numberOfLines={1} className="text-caption text-content-muted">
                        {activeBag.catalog.brand.name}
                      </Text>
                    ) : null}
                  </View>
                  {activeBagVolume ? <Badge tone="success" label={activeBagVolume} /> : null}
                </View>

                {/* Poids total à gauche + nombre d'équipements à droite */}
                <View className="flex-row items-end justify-between gap-3 pt-0.5">
                  <View className="gap-0.5">
                    <Weight
                      grams={shownTotalG}
                      className="text-[30px] font-extrabold leading-[36px] text-content"
                    />
                    <Text className="text-caption font-medium text-content-muted">
                      {active !== null ? `poids · ${activeLabel?.toLowerCase()}` : 'poids du sac'}
                    </Text>
                  </View>

                  <View className="items-end gap-1">
                    <Text className="text-body font-bold tabular-nums text-content">
                      {shownCount} {shownCount > 1 ? 'équipements' : 'équipement'}
                    </Text>
                    {unweighed > 0 ? (
                      <Badge tone="warning" label={`${unweighed} sans poids`} />
                    ) : null}
                  </View>
                </View>

                {/* Barre de répartition horizontale dynamique + légende des 3 principales catégories */}
                {breakdown.top3.length > 0 && lockerTotalG > 0 ? (
                  <View className="gap-3 pt-1">
                    <View className="h-3 w-full flex-row gap-1 overflow-hidden rounded-full bg-surface-raised">
                      {breakdown.top3.map((seg) => (
                        <View
                          key={seg.catId}
                          className="h-full rounded-full"
                          style={{ flex: seg.grams, backgroundColor: seg.color }}
                        />
                      ))}
                      {breakdown.remainderG > 0 ? (
                        <View
                          className="h-full rounded-full"
                          style={{ flex: breakdown.remainderG, backgroundColor: REMAINDER_COLOR }}
                        />
                      ) : null}
                    </View>

                    <View className="flex-row flex-wrap items-center justify-between gap-y-1.5">
                      {breakdown.top3.map((seg) => (
                        <View key={seg.catId} className="flex-row items-center gap-1.5">
                          <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
                          <Text className="text-caption text-content-muted">{seg.label}</Text>
                          <Text className="text-caption font-bold tabular-nums text-content">
                            {formatGrams(seg.grams)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                {/* Bouton discret centré en bas de carte : Changer de sac */}
                <View className="border-t border-border pt-2.5">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Changer de sac principal"
                    hitSlop={8}
                    onPress={() => {
                      haptic.tap();
                      setBagPickerOpen(true);
                    }}
                    className="min-h-[36px] flex-row items-center justify-center gap-1.5 self-center px-3"
                  >
                    <RefreshCw size={14} color={palette.forest[700]} strokeWidth={2.2} />
                    <Text className="text-label font-bold text-forest-700">Changer de sac</Text>
                  </Pressable>
                </View>
              </Card>

              {/* Chips de filtres par catégorie (scroll horizontal) */}
              {chips.length >= 1 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  className="-mx-6 grow-0"
                  contentContainerClassName="gap-2 px-6"
                >
                  <Chip
                    label="Tout"
                    count={items?.length ?? 0}
                    selected={active === null}
                    onPress={() => setFilter(null)}
                  />
                  {chips.map((c) => {
                    const selected = active === c.id;
                    return (
                      <Chip
                        key={c.id}
                        label={c.label}
                        selected={selected}
                        leading={<CategoryMiniIcon slug={c.slug} selected={selected} />}
                        onPress={() => setFilter(c.id)}
                      />
                    );
                  })}
                </ScrollView>
              ) : null}
            </View>
          }
          renderItem={({ item }) => {
            const categoryId = effectiveCategoryId(item);
            return (
              <GearRow
                item={item}
                categoryName={index.byId.get(categoryId ?? -1)?.name}
                categorySlug={index.byId.get(rootCategoryId(categoryId, index) ?? -1)?.slug}
                onPress={() => router.push({ pathname: '/gear/[id]', params: { id: item.id } })}
              />
            );
          }}
          ListFooterComponent={<CommunityBanner onContribute={goContribute} />}
        />
      </Screen>
    );
  }

  return (
    <View className="flex-1 bg-background">
      {body}

      <Dialog
        visible={bagPickerOpen}
        title="Sac principal du casier"
        icon={Backpack}
        confirmLabel={backpacks.length > 0 ? 'Ajouter un nouveau sac' : 'Ajouter mon premier sac'}
        cancelLabel="Fermer"
        onConfirm={() => {
          setBagPickerOpen(false);
          goAdd();
        }}
        onCancel={() => setBagPickerOpen(false)}
      >
        {backpacks.length > 0 ? (
          <View className="gap-2">
            <Text className="pb-1 text-caption text-content-muted">
              Sélectionnez le sac à dos mis en avant en tête de votre casier :
            </Text>
            {backpacks.map((bag) => {
              const selected = activeBag?.id === bag.id;
              const vol = extractGearVolume(bag);
              const w = unitWeightG(bag);
              const specs = [vol, w > 0 ? formatGrams(w) : null].filter(Boolean).join(' · ');
              return (
                <Pressable
                  key={bag.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => void chooseBag(bag.id)}
                  className={`min-h-[54px] flex-row items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 ${
                    selected ? 'border-forest-700 bg-forest-50' : 'border-border bg-surface active:bg-surface-raised'
                  }`}
                >
                  <View className="flex-1 gap-0.5">
                    <Text numberOfLines={1} className="text-body font-bold text-content">
                      {gearName(bag)}
                    </Text>
                    {specs ? <Text className="text-caption tabular-nums text-content-muted">{specs}</Text> : null}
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
        ) : (
          <Text className="text-body text-content-muted">
            Aucun sac à dos dédié n’est encore enregistré dans votre casier. Ajoutez votre sac pour suivre son volume et
            son poids à vide.
          </Text>
        )}
      </Dialog>
    </View>
  );
}

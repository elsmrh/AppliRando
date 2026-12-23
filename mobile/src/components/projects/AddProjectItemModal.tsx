import { Backpack, Check, Plus, Scale, Search, Users, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { CategoryAvatar } from '@/components/gear/CategoryAvatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useCategoryIndex } from '@/hooks/useCategories';
import { useAddProjectItem } from '@/hooks/useProjects';
import { useUserGear, type UserGearRow } from '@/hooks/useUserGear';
import { rootCategoryId } from '@/lib/categories';
import { errorMessage } from '@/lib/errors';
import { effectiveCategoryId, gearName, unitWeightG } from '@/lib/gear';
import { haptic } from '@/lib/haptics';
import { formatGrams, parseOptionalInt } from '@/lib/numbers';
import { colors, palette } from '@/theme';
import type { ItemScope } from '@/types/models';

type TabSource = 'locker' | 'custom';

type Props = {
  visible: boolean;
  projectId: string;
  defaultScope?: ItemScope;
  existingGearIds: ReadonlySet<string>;
  currentUserId: string | null;
  onClose: () => void;
};

export function AddProjectItemModal({
  visible,
  projectId,
  defaultScope = 'personal',
  existingGearIds,
  currentUserId,
  onClose,
}: Props) {
  const { height } = useWindowDimensions();
  const gear = useUserGear();
  const { index } = useCategoryIndex();
  const addItem = useAddProjectItem();

  const [scope, setScope] = useState<ItemScope>(defaultScope);
  const [source, setSource] = useState<TabSource>('locker');
  const [search, setSearch] = useState('');
  const [addingGearId, setAddingGearId] = useState<string | null>(null);

  // Ajout libre
  const [customName, setCustomName] = useState('');
  const [customWeight, setCustomWeight] = useState('');
  const [customQty, setCustomQty] = useState('1');
  const [assignSelfOnShared, setAssignSelfOnShared] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const filteredGear = useMemo(() => {
    const list = gear.data ?? [];
    const term = search.trim().toLowerCase();
    if (!term) return list;
    return list.filter((g) => {
      const n = gearName(g).toLowerCase();
      const b = (g.catalog?.brand?.name ?? '').toLowerCase();
      return n.includes(term) || b.includes(term);
    });
  }, [gear.data, search]);

  const handlePickFromLocker = async (row: UserGearRow) => {
    setError(null);
    setAddingGearId(row.id);
    try {
      await addItem.mutateAsync({
        projectId,
        scope,
        userGearId: row.id,
        catalogItemId: row.catalog_item_id,
        categoryId: effectiveCategoryId(row),
        name: gearName(row),
        unitWeightG: unitWeightG(row),
        quantity: 1,
        assignToUserId: scope === 'shared' && assignSelfOnShared ? currentUserId : null,
      });
      haptic.success();
    } catch (e) {
      haptic.warning();
      setError(errorMessage(e));
    } finally {
      setAddingGearId(null);
    }
  };

  const handleAddCustom = async () => {
    const trimmed = customName.trim();
    const parsedW = parseOptionalInt(customWeight, 0, 50_000, 'Poids unitaire');
    const parsedQ = parseOptionalInt(customQty, 1, 50, 'Quantité');

    if (trimmed.length < 2) {
      haptic.warning();
      setError('Donnez un nom d’au moins 2 caractères.');
      return;
    }
    if (parsedW.error || parsedQ.error) {
      haptic.warning();
      setError(parsedW.error ?? parsedQ.error);
      return;
    }

    setError(null);
    try {
      await addItem.mutateAsync({
        projectId,
        scope,
        name: trimmed,
        unitWeightG: parsedW.value ?? 0,
        quantity: parsedQ.value ?? 1,
        assignToUserId: scope === 'shared' && assignSelfOnShared ? currentUserId : null,
      });
      haptic.success();
      setCustomName('');
      setCustomWeight('');
      setCustomQty('1');
      onClose();
    } catch (e) {
      haptic.warning();
      setError(errorMessage(e));
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/50">
        <Pressable accessibilityLabel="Fermer" style={StyleSheet.absoluteFill} onPress={onClose} />

        <View
          accessibilityViewIsModal
          style={{ maxHeight: height * 0.86 }}
          className="gap-4 rounded-t-3xl border-t border-border bg-background px-6 pb-8 pt-5"
        >
          {/* En-tête */}
          <View className="flex-row items-center justify-between">
            <Text accessibilityRole="header" className="text-heading font-extrabold text-content">
              Ajouter au projet
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fermer la fenêtre"
              onPress={onClose}
              className="h-9 w-9 items-center justify-center rounded-full bg-surface border border-border"
            >
              <X size={18} color={colors.text} />
            </Pressable>
          </View>

          {/* Destination : Personnel vs Sac commun */}
          <View accessibilityRole="radiogroup" className="flex-row gap-2">
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected: scope === 'personal' }}
              onPress={() => {
                haptic.select();
                setScope('personal');
              }}
              className={`h-11 flex-1 flex-row items-center justify-center gap-2 rounded-2xl border ${
                scope === 'personal' ? 'border-forest-700 bg-forest-700' : 'border-border bg-surface'
              }`}
            >
              <Backpack size={16} color={scope === 'personal' ? palette.mineral[50] : colors.text} />
              <Text className={`text-label ${scope === 'personal' ? 'font-bold text-mineral-50' : 'text-content'}`}>
                Mon sac perso
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected: scope === 'shared' }}
              onPress={() => {
                haptic.select();
                setScope('shared');
              }}
              className={`h-11 flex-1 flex-row items-center justify-center gap-2 rounded-2xl border ${
                scope === 'shared' ? 'border-forest-700 bg-forest-700' : 'border-border bg-surface'
              }`}
            >
              <Users size={16} color={scope === 'shared' ? palette.mineral[50] : colors.text} />
              <Text className={`text-label ${scope === 'shared' ? 'font-bold text-mineral-50' : 'text-content'}`}>
                Sac commun
              </Text>
            </Pressable>
          </View>

          {/* Option d'attribution rapide si Sac commun */}
          {scope === 'shared' ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: assignSelfOnShared }}
              onPress={() => {
                haptic.select();
                setAssignSelfOnShared((v) => !v);
              }}
              className="flex-row items-center justify-between rounded-2xl border border-forest-100 bg-forest-50 px-3.5 py-2.5"
            >
              <Text className="text-caption font-semibold text-forest-800">
                Me l’attribuer comme porteur par défaut
              </Text>
              <View
                className={`h-5 w-5 items-center justify-center rounded-md border ${
                  assignSelfOnShared ? 'border-forest-700 bg-forest-700' : 'border-border-strong bg-surface'
                }`}
              >
                {assignSelfOnShared ? <Check size={13} color={palette.mineral[50]} strokeWidth={2.8} /> : null}
              </View>
            </Pressable>
          ) : null}

          {/* Onglets source : Depuis mon casier | Ajout libre */}
          <View className="flex-row rounded-2xl border border-border bg-surface p-1">
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: source === 'locker' }}
              onPress={() => {
                setError(null);
                setSource('locker');
              }}
              className={`h-9 flex-1 items-center justify-center rounded-xl ${
                source === 'locker' ? 'bg-forest-50' : ''
              }`}
            >
              <Text className={`text-caption font-bold ${source === 'locker' ? 'text-forest-700' : 'text-content-muted'}`}>
                Depuis mon casier ({gear.data?.length ?? 0})
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: source === 'custom' }}
              onPress={() => {
                setError(null);
                setSource('custom');
              }}
              className={`h-9 flex-1 items-center justify-center rounded-xl ${
                source === 'custom' ? 'bg-forest-50' : ''
              }`}
            >
              <Text className={`text-caption font-bold ${source === 'custom' ? 'text-forest-700' : 'text-content-muted'}`}>
                Saisie libre (eau, rations…)
              </Text>
            </Pressable>
          </View>

          {error ? (
            <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-3.5 py-2.5">
              <Text className="text-caption font-medium text-danger-600">{error}</Text>
            </View>
          ) : null}

          {source === 'locker' ? (
            <View className="gap-3">
              {(gear.data?.length ?? 0) > 4 ? (
                <TextField
                  label="Filtrer mon casier"
                  icon={Search}
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Tente, réchaud, doudoune…"
                />
              ) : null}

              <ScrollView style={{ maxHeight: height * 0.42 }} showsVerticalScrollIndicator={false}>
                <View className="gap-2 pb-2">
                  {filteredGear.length === 0 ? (
                    <View className="items-center gap-2 rounded-2xl border border-border bg-surface p-5">
                      <Text className="text-center text-body text-content-muted">
                        {(gear.data?.length ?? 0) === 0
                          ? 'Votre casier est vide. Utilisez l’onglet « Saisie libre » ou remplissez d’abord votre casier.'
                          : 'Aucun équipement ne correspond à votre recherche.'}
                      </Text>
                    </View>
                  ) : (
                    filteredGear.map((row) => {
                      const alreadyInProject = existingGearIds.has(row.id);
                      const catId = effectiveCategoryId(row);
                      const rootSlug = index.byId.get(rootCategoryId(catId, index) ?? -1)?.slug;
                      const w = unitWeightG(row);
                      const isAdding = addingGearId === row.id;

                      return (
                        <Pressable
                          key={row.id}
                          accessibilityRole="button"
                          disabled={alreadyInProject || isAdding}
                          onPress={() => void handlePickFromLocker(row)}
                          className={`min-h-[64px] flex-row items-center gap-3 rounded-2xl border p-3 ${
                            alreadyInProject
                              ? 'border-forest-100 bg-forest-50/60 opacity-75'
                              : 'border-border bg-surface active:bg-surface-raised'
                          }`}
                        >
                          <CategoryAvatar slug={rootSlug} />
                          <View className="flex-1 gap-0.5">
                            <Text numberOfLines={1} className="text-body font-bold text-content">
                              {gearName(row)}
                            </Text>
                            <Text className="text-caption tabular-nums text-content-muted">
                              {w > 0 ? formatGrams(w) : 'Poids non renseigné'}
                            </Text>
                          </View>

                          {alreadyInProject ? (
                            <Badge tone="success" icon={Check} label="Ajouté" />
                          ) : (
                            <View className="h-9 w-9 items-center justify-center rounded-full bg-primary">
                              <Plus size={18} color={palette.mineral[50]} strokeWidth={2.4} />
                            </View>
                          )}
                        </Pressable>
                      );
                    })
                  )}
                </View>
              </ScrollView>
            </View>
          ) : (
            <ScrollView style={{ maxHeight: height * 0.48 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View className="gap-3.5 pb-2">
                <TextField
                  label="Nom de l'objet"
                  value={customName}
                  onChangeText={setCustomName}
                  placeholder="Eau 1,5 L, Cartouche gaz, Rations lyophilisées…"
                  maxLength={120}
                  autoCapitalize="sentences"
                />

                <View className="flex-row items-start gap-3">
                  <View className="flex-1">
                    <TextField
                      label="Poids unitaire"
                      icon={Scale}
                      value={customWeight}
                      onChangeText={setCustomWeight}
                      suffix="g"
                      tabular
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholder="450"
                    />
                  </View>
                  <View className="w-28">
                    <TextField
                      label="Quantité"
                      value={customQty}
                      onChangeText={setCustomQty}
                      tabular
                      keyboardType="number-pad"
                      maxLength={2}
                      placeholder="1"
                    />
                  </View>
                </View>

                <View className="pt-1">
                  <Button
                    label="Ajouter à la liste"
                    icon={Plus}
                    loading={addItem.isPending}
                    onPress={() => void handleAddCustom()}
                  />
                </View>
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

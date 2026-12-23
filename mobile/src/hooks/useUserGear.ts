import type { QueryData } from '@supabase/supabase-js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DataError, unwrap, unwrapList } from '@/lib/errors';
import { qk } from '@/lib/queryKeys';
import { supabase } from '@/lib/supabase';
import { useUserId } from '@/providers/AuthProvider';
import type { TablesInsert, TablesUpdate } from '@/types/database';

import { requireUserId } from './useProfile';

const USER_GEAR_SELECT =
  '*, category:categories(id,name,slug,parent_id), catalog:gear_catalog(id,name,weight_g,volume_l,barcode,status,image_url,category_id,rating_avg,rating_count,brand:brands(id,name))';

const userGearListQuery = (uid: string) =>
  supabase.from('user_gear').select(USER_GEAR_SELECT).eq('owner_id', uid).is('archived_at', null).order('created_at', { ascending: false });

/** Ligne du casier + fiche catalogue + catégorie perso, typée depuis database.ts. */
export type UserGearRow = QueryData<ReturnType<typeof userGearListQuery>>[number];

export function useUserGear() {
  const userId = useUserId();
  return useQuery({
    queryKey: qk.userGear(userId),
    enabled: userId !== null,
    queryFn: () => unwrapList(userGearListQuery(requireUserId(userId))),
  });
}

/** Un élément du casier ; démarre instantanément depuis la liste déjà en cache. */
export function useUserGearItem(id: string | undefined) {
  const userId = useUserId();
  const qc = useQueryClient();
  return useQuery({
    queryKey: qk.userGearItem(userId, id ?? ''),
    enabled: userId !== null && !!id,
    initialData: () => qc.getQueryData<UserGearRow[]>(qk.userGear(userId))?.find((g) => g.id === id),
    initialDataUpdatedAt: () => qc.getQueryState(qk.userGear(userId))?.dataUpdatedAt,
    queryFn: (): Promise<UserGearRow> =>
      unwrap(supabase.from('user_gear').select(USER_GEAR_SELECT).eq('id', id as string).eq('owner_id', requireUserId(userId)).single()),
  });
}

export type AddUserGearInput = {
  /** Fiche du catalogue (approuvée, ou propre soumission en attente — autorisé par le schéma). */
  catalogItemId?: string | null;
  /** Obligatoire si aucune fiche catalogue (contrainte gear_identity). */
  customName?: string | null;
  categoryId?: number | null;
  weightG?: number | null;
  quantity?: number;
  notes?: string | null;
};

export function useAddUserGear() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: AddUserGearInput): Promise<UserGearRow> => {
      const customName = input.customName?.trim() || null;
      if (!input.catalogItemId && !customName) {
        throw new DataError('Donnez un nom à cet équipement.', 'validation');
      }
      const row: TablesInsert<'user_gear'> = {
        owner_id: requireUserId(userId),
        catalog_item_id: input.catalogItemId ?? null,
        custom_name: customName,
        category_id: input.categoryId ?? null,
        weight_g: input.weightG ?? null,
        quantity: input.quantity ?? 1,
        notes: input.notes ?? null,
      };
      return unwrap(supabase.from('user_gear').insert(row).select(USER_GEAR_SELECT).single());
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.userGear(userId) }),
  });
}

/** Colonnes éditables du casier (owner_id, catalog_item_id, archived_at ne sont jamais envoyés). */
export type UserGearPatch = Pick<
  TablesUpdate<'user_gear'>,
  | 'custom_name'
  | 'weight_g'
  | 'quantity'
  | 'condition'
  | 'is_shareable'
  | 'is_favorite'
  | 'rating'
  | 'rating_comfort'
  | 'rating_durability'
  | 'rating_value'
  | 'review'
  | 'notes'
>;

export function useUpdateUserGear() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UserGearPatch }): Promise<UserGearRow> =>
      // .single() : si la RLS filtre la ligne (plus à nous), PGRST116 → DataError not_found.
      unwrap(supabase.from('user_gear').update(patch).eq('id', id).eq('owner_id', requireUserId(userId)).select(USER_GEAR_SELECT).single()),
    onSuccess: (row) => {
      qc.setQueryData(qk.userGearItem(userId, row.id), row);
      // La note moyenne communautaire du catalogue dépend de nos ratings.
      void qc.invalidateQueries({ queryKey: qk.userGear(userId) });
      void qc.invalidateQueries({ queryKey: qk.catalog() });
    },
  });
}

export function useDeleteUserGear() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      const rows = await unwrapList(supabase.from('user_gear').delete().eq('id', id).eq('owner_id', requireUserId(userId)).select('id'));
      if (rows.length === 0) throw new DataError('Élément introuvable (déjà supprimé ?).', 'not_found');
    },
    onSuccess: (_void, id) => {
      qc.removeQueries({ queryKey: qk.userGearItem(userId, id) });
      void qc.invalidateQueries({ queryKey: qk.userGear(userId) });
      void qc.invalidateQueries({ queryKey: qk.catalog() });
    },
  });
}

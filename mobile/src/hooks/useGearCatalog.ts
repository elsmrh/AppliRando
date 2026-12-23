import type { QueryData } from '@supabase/supabase-js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { barcodeVariants } from '@/lib/barcode';
import { DataError, unwrap, unwrapList, unwrapMaybe } from '@/lib/errors';
import { escapeLike } from '@/lib/numbers';
import { qk } from '@/lib/queryKeys';
import { supabase } from '@/lib/supabase';
import type { TablesInsert } from '@/types/database';

import { findOrCreateBrand } from './useBrands';

const CATALOG_SELECT = '*, brand:brands(id,name), category:categories(id,name,slug,parent_id)';

// Utilisé uniquement au niveau des types (inférence du résultat de la requête).
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const catalogListQuery = () => supabase.from('gear_catalog').select(CATALOG_SELECT);
/** Fiche catalogue enrichie (marque + catégorie), typée depuis database.ts. */
export type CatalogItem = QueryData<ReturnType<typeof catalogListQuery>>[number];

/** RLS : on ne voit que les fiches approuvées + ses propres soumissions (pending/rejected). */
const VISIBLE_STATUSES = ['approved', 'pending'] as const;

// --- lecture ------------------------------------------------------------------------------------

export function useCatalogItem(id: string | undefined) {
  return useQuery({
    queryKey: qk.catalogItem(id ?? ''),
    enabled: !!id,
    queryFn: async (): Promise<CatalogItem> => {
      const row = await unwrapMaybe(supabase.from('gear_catalog').select(CATALOG_SELECT).eq('id', id as string).maybeSingle());
      if (!row) throw new DataError('Fiche introuvable ou non encore validée.', 'not_found');
      return row;
    },
  });
}

/** Recherche texte (insensible à la casse) sur le nom. Min. 2 caractères, 30 résultats. */
export function useCatalogSearch(term: string) {
  const clean = term.trim();
  return useQuery({
    queryKey: qk.catalogSearch(clean.toLowerCase()),
    enabled: clean.length >= 2,
    staleTime: 30_000,
    queryFn: () =>
      unwrapList(
        supabase
          .from('gear_catalog')
          .select(CATALOG_SELECT)
          .ilike('name', `%${escapeLike(clean)}%`)
          .in('status', VISIBLE_STATUSES)
          .order('rating_count', { ascending: false })
          .order('name')
          .limit(30),
      ),
  });
}

/**
 * Recherche par code-barres normalisé (toutes variantes UPC/EAN). L'unicité en base ne porte que
 * sur les fiches vivantes (pending/approved) : au plus une fiche visible. On préfère « approved ».
 * Renvoie null si inconnu — ou si la fiche existe mais est en attente chez un autre membre
 * (invisible par RLS) ; le cas est alors rattrapé à la soumission (violation d'unicité).
 */
export async function fetchCatalogByBarcode(code: string): Promise<CatalogItem | null> {
  const rows = await unwrapList(
    supabase.from('gear_catalog').select(CATALOG_SELECT).in('barcode', barcodeVariants(code)).in('status', VISIBLE_STATUSES).limit(5),
  );
  return rows.find((r) => r.status === 'approved') ?? rows[0] ?? null;
}

/** Recherche déclenchée à la demande (scanner) : état pending/error fournis par la mutation. */
export function useBarcodeLookup() {
  return useMutation({ mutationFn: (code: string) => fetchCatalogByBarcode(code) });
}

// --- soumission pour modération ---------------------------------------------------------------------

export type SubmitCatalogInput = {
  name: string;
  brandName?: string | null;
  categoryId: number;
  barcode?: string | null;
  weightG?: number | null;
  volumeL?: number | null;
};

/** Nom de l'index unique partiel des codes-barres (migration 1 §4). */
export const BARCODE_UNIQUE_INDEX = 'gear_catalog_barcode_key';

/**
 * Crée une fiche. Le trigger gear_catalog_guard force status='pending' et submitted_by=auth.uid() :
 * on n'envoie donc volontairement aucun champ de modération. La fiche créée est relisible par
 * son auteur (policy catalog_select), ce qui permet le `returning`.
 */
export function useSubmitCatalogItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SubmitCatalogInput): Promise<CatalogItem> => {
      const brandId = input.brandName?.trim() ? await findOrCreateBrand(input.brandName) : null;
      const row: TablesInsert<'gear_catalog'> = {
        name: input.name.trim(),
        category_id: input.categoryId,
        brand_id: brandId,
        barcode: input.barcode ?? null,
        weight_g: input.weightG ?? null,
        volume_l: input.volumeL ?? null,
      };
      return unwrap(supabase.from('gear_catalog').insert(row).select(CATALOG_SELECT).single());
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.catalog() });
      void qc.invalidateQueries({ queryKey: qk.brands() });
    },
  });
}

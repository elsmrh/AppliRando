import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { buildCategoryIndex } from '@/lib/categories';
import { unwrapList } from '@/lib/errors';
import { qk } from '@/lib/queryKeys';
import { supabase } from '@/lib/supabase';

/** Référentiel quasi statique : mis en cache 1 h, partagé par tous les écrans. */
export function useCategories() {
  return useQuery({
    queryKey: qk.categories(),
    staleTime: 60 * 60_000,
    queryFn: () => unwrapList(supabase.from('categories').select('*').order('sort_order').order('name')),
  });
}

/** Arborescence prête à l'emploi (racines, enfants, accès par id). */
export function useCategoryIndex() {
  const query = useCategories();
  const index = useMemo(() => buildCategoryIndex(query.data ?? []), [query.data]);
  return { ...query, index };
}

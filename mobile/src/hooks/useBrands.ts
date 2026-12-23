import { useQuery, useQueryClient } from '@tanstack/react-query';

import { DataError, toDataError, unwrapList, unwrapMaybe } from '@/lib/errors';
import { escapeLike } from '@/lib/numbers';
import { qk } from '@/lib/queryKeys';
import { supabase } from '@/lib/supabase';

/** Liste complète (plafonnée) — pour de grosses volumétries, préférer useBrandSearch. */
export function useBrands() {
  return useQuery({
    queryKey: qk.brands(),
    staleTime: 10 * 60_000,
    queryFn: () => unwrapList(supabase.from('brands').select('id, name').order('name').limit(500)),
  });
}

/** Suggestions de marques pendant la saisie (recherche serveur, 8 résultats). */
export function useBrandSearch(term: string) {
  const clean = term.trim();
  return useQuery({
    queryKey: qk.brandSearch(clean.toLowerCase()),
    enabled: clean.length >= 1,
    staleTime: 5 * 60_000,
    queryFn: () =>
      unwrapList(
        supabase.from('brands').select('id, name').ilike('name', `%${escapeLike(clean)}%`).order('name').limit(8),
      ),
  });
}

/**
 * Retrouve une marque (insensible à la casse) ou la crée. brands : insertion libre pour tout
 * utilisateur connecté, unicité sur lower(name) → une course entre deux créations (23505)
 * se résout en relisant la marque gagnante.
 */
export async function findOrCreateBrand(rawName: string): Promise<number> {
  const name = rawName.trim().replace(/\s+/g, ' ');
  if (name.length === 0) throw new DataError('Le nom de la marque est vide.', 'validation');

  const find = () =>
    unwrapMaybe(supabase.from('brands').select('id, name').ilike('name', escapeLike(name)).limit(1).maybeSingle());

  const existing = await find();
  if (existing) return existing.id;

  const { data, error } = await supabase.from('brands').insert({ name }).select('id, name').single();
  if (!error) return data.id;
  if (error.code === '23505') {
    const winner = await find();
    if (winner) return winner.id;
  }
  throw toDataError(error);
}

/** Invalide les listes de marques après création (utilisé par la soumission de fiche). */
export function useInvalidateBrands() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: qk.brands() });
}

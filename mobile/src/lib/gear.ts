import type { UserGearRow } from '@/hooks/useUserGear';
import type { Category } from '@/types/models';

/** Nom affiché : surnom personnel, sinon nom de la fiche catalogue. */
export function gearName(g: UserGearRow): string {
  return g.custom_name?.trim() || g.catalog?.name || 'Équipement sans nom';
}

/** Poids unitaire effectif : pesée perso > poids catalogue > 0. */
export function unitWeightG(g: UserGearRow): number {
  return g.weight_g ?? g.catalog?.weight_g ?? 0;
}

export function lineWeightG(g: UserGearRow): number {
  return unitWeightG(g) * g.quantity;
}

/** Catégorie effective : choix perso, sinon celle de la fiche catalogue. */
export function effectiveCategoryId(g: UserGearRow): number | null {
  return g.category_id ?? g.catalog?.category_id ?? null;
}

/** Indique si l'équipement est un sac à dos (catégorie « backpack » ou « bags », hors bâtons/housse). */
export function isBackpackGear(g: UserGearRow, categoriesById: ReadonlyMap<number, Category>): boolean {
  const cat = categoriesById.get(effectiveCategoryId(g) ?? -1);
  if (cat?.slug === 'backpack' || cat?.slug === 'bags') return true;
  if (!cat && /sac\s+à\s+dos/i.test(gearName(g))) return true;
  return false;
}

/** Volume formaté (« 48 L ») depuis la fiche catalogue ou la note structurée si disponible. */
export function extractGearVolume(g: UserGearRow): string | null {
  if (g.catalog?.volume_l !== null && g.catalog?.volume_l !== undefined) {
    return `${String(g.catalog.volume_l).replace('.', ',')} L`;
  }
  const match = g.notes?.match(/(\d+(?:[.,]\d{1,2})?)\s*L\b/i);
  if (match) return `${match[1].replace('.', ',')} L`;
  return null;
}

export const CONDITION_LABELS = {
  new: 'Neuf',
  good: 'Bon état',
  worn: 'Usé',
  needs_repair: 'À réparer',
  retired: 'Retiré',
} as const;

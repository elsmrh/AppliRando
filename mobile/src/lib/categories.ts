import type { Category } from '@/types/models';

export type CategoryIndex = {
  byId: Map<number, Category>;
  roots: Category[];
  childrenOf: Map<number, Category[]>;
};

const bySortOrder = (a: Category, b: Category) => a.sort_order - b.sort_order || a.name.localeCompare(b.name);

export function buildCategoryIndex(list: readonly Category[]): CategoryIndex {
  const byId = new Map<number, Category>();
  const childrenOf = new Map<number, Category[]>();
  for (const c of list) byId.set(c.id, c);
  const roots: Category[] = [];
  for (const c of list) {
    if (c.parent_id === null || !byId.has(c.parent_id)) {
      roots.push(c);
    } else {
      const siblings = childrenOf.get(c.parent_id) ?? [];
      siblings.push(c);
      childrenOf.set(c.parent_id, siblings);
    }
  }
  roots.sort(bySortOrder);
  for (const siblings of childrenOf.values()) siblings.sort(bySortOrder);
  return { byId, roots, childrenOf };
}

/** Catégorie racine d'une catégorie (elle-même si c'est une racine). Garde-fou anti-cycle. */
export function rootCategoryId(id: number | null, index: CategoryIndex): number | null {
  let current = id;
  for (let depth = 0; current !== null && depth < 8; depth++) {
    const node = index.byId.get(current);
    if (!node) return null;
    if (node.parent_id === null || !index.byId.has(node.parent_id)) return node.id;
    current = node.parent_id;
  }
  return null;
}

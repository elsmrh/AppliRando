import type { CatalogItem } from '@/hooks/useGearCatalog';

export type ScanSetupPayload =
  | { kind: 'found'; item: CatalogItem }
  | { kind: 'unknown'; barcode: string };

let pending: ScanSetupPayload | null = null;

/** Relais léger entre `/gear/scan?returnTo=setup` et l'écran Configuration 2/2. */
export const scanHandoff = {
  set(payload: ScanSetupPayload) {
    pending = payload;
  },
  consume(): ScanSetupPayload | null {
    const next = pending;
    pending = null;
    return next;
  },
};

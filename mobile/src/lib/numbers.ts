// Lecture des champs numériques de formulaires (saisie utilisateur, virgule et espaces tolérés).

export type Parsed = { value: number | null; error: string | null };

/** Entier facultatif (espaces de milliers tolérés, ex. « 1 180 ») : chaîne vide → null. */
export function parseOptionalInt(raw: string, min: number, max: number, label: string): Parsed {
  const text = raw.replace(/\s+/g, '');
  if (!text) return { value: null, error: null };
  if (!/^\d+$/.test(text)) return { value: null, error: `${label} : nombre entier attendu.` };
  const n = Number(text);
  if (n < min || n > max) return { value: null, error: `${label} : entre ${min} et ${max}.` };
  return { value: n, error: null };
}

/** Décimal facultatif (virgule acceptée, 2 décimales max, ex. « 48 » ou « 45,5 ») : chaîne vide → null. */
export function parseOptionalDecimal(raw: string, min: number, max: number, label: string): Parsed {
  const text = raw.replace(/\s+/g, '').replace(',', '.');
  if (!text) return { value: null, error: null };
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { value: null, error: `${label} : nombre attendu (ex. 48).` };
  const n = Number(text);
  if (n < min || n > max) return { value: null, error: `${label} : entre ${min} et ${max}.` };
  return { value: Math.round(n * 100) / 100, error: null };
}

/** Kilogrammes décimaux (« 12,5 ») convertis en grammes entiers. Chaîne vide → null. */
export function parseOptionalKgToGrams(raw: string, minKg: number, maxKg: number, label: string): Parsed {
  const text = raw.replace(/\s+/g, '').replace(',', '.');
  if (!text) return { value: null, error: null };
  if (!/^\d+(\.\d{1,3})?$/.test(text)) return { value: null, error: `${label} : nombre attendu (ex. 12,5).` };
  const kg = Number(text);
  if (kg < minKg || kg > maxKg) return { value: null, error: `${label} : entre ${minKg} et ${maxKg} kg.` };
  return { value: Math.round(kg * 1000), error: null };
}

/** Poids lisible : 850 g, 1,25 kg. (Pas d'Intl : comportement identique sur tous les moteurs JS.) */
export function formatWeight(grams: number): string {
  if (grams < 1000) return `${Math.round(grams)} g`;
  return `${(Math.round(grams / 10) / 100).toString().replace('.', ',')} kg`;
}

/** Poids toujours exprimé en grammes avec séparateur de milliers (« 1 540 g »). */
export function formatGrams(grams: number): string {
  const rounded = Math.round(grams);
  const formatted = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${formatted} g`;
}

/** Échappe % _ \ pour un motif ILIKE construit à partir d'une saisie libre. */
export function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (m) => `\\${m}`);
}

// Normalisation des codes-barres. Contrainte base : gear_catalog.barcode ~ '^[0-9]{8,14}$'.
//
// iOS renvoie un UPC-A (12 chiffres) comme un EAN-13 précédé d'un 0, Android le renvoie tel quel :
// on stocke donc la forme canonique GTIN-13 et on recherche les deux variantes.

/** Forme canonique : chiffres uniquement, 8 à 14 caractères, UPC-A (12) complété en GTIN-13. */
export function normalizeBarcode(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 14) return null;
  return digits.length === 12 ? `0${digits}` : digits;
}

/** Toutes les écritures sous lesquelles ce code peut exister en base. */
export function barcodeVariants(code: string): string[] {
  const variants = new Set<string>([code]);
  if (code.length === 13 && code.startsWith('0')) variants.add(code.slice(1)); // UPC-A
  if (code.length === 12) variants.add(`0${code}`);
  return [...variants];
}

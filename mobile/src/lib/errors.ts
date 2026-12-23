// Erreurs de la couche data : toute erreur PostgREST est convertie en DataError typée,
// ce qui permet (1) des messages français cohérents, (2) une politique de retry fine,
// (3) la détection de cas métier précis (ex. code-barres déjà pris).

export type DataErrorKind = 'permission' | 'conflict' | 'validation' | 'not_found' | 'network' | 'unknown';

type ErrorLike = { message: string; code?: string | null; details?: string | null };

const KIND_BY_CODE: Record<string, DataErrorKind> = {
  '42501': 'permission', // RLS / privilège de colonne
  '23505': 'conflict', // unicité
  '23503': 'validation', // clé étrangère
  '23514': 'validation', // CHECK
  '23502': 'validation', // NOT NULL
  '22P02': 'validation', // format invalide (uuid, enum…)
  '22001': 'validation', // texte trop long
  '22003': 'validation', // valeur hors limites
  P0001: 'validation', // RAISE EXCEPTION d'un trigger (message déjà en français)
  PGRST116: 'not_found', // .single() sans ligne (inclut les écritures filtrées par la RLS)
};

const FRIENDLY: Record<DataErrorKind, string> = {
  permission: "Action non autorisée pour votre compte.",
  conflict: 'Cet élément existe déjà.',
  validation: 'Les données saisies sont refusées par le serveur.',
  not_found: 'Élément introuvable (il a peut-être été supprimé).',
  network: 'Connexion impossible. Vérifiez votre réseau et réessayez.',
  unknown: 'Une erreur est survenue. Réessayez.',
};

export class DataError extends Error {
  readonly kind: DataErrorKind;
  readonly code: string | null;
  readonly details: string | null;
  readonly raw: string;

  constructor(message: string, kind: DataErrorKind, opts: { code?: string | null; details?: string | null; raw?: string } = {}) {
    super(message);
    Object.setPrototypeOf(this, DataError.prototype);
    this.name = 'DataError';
    this.kind = kind;
    this.code = opts.code ?? null;
    this.details = opts.details ?? null;
    this.raw = opts.raw ?? message;
  }

  /** Vrai si l'erreur est la violation de l'unicité `constraint` (nom d'index ou de contrainte). */
  isUniqueViolation(constraint: string): boolean {
    return this.code === '23505' && this.raw.includes(constraint);
  }
}

export function toDataError(e: ErrorLike): DataError {
  const code = e.code ?? null;
  const raw = e.message ?? '';
  let kind: DataErrorKind = code ? (KIND_BY_CODE[code] ?? 'unknown') : 'unknown';
  if (!code && /network|failed to fetch|timeout|offline/i.test(raw)) kind = 'network';
  const message = code === 'P0001' ? raw : FRIENDLY[kind];
  return new DataError(message, kind, { code, details: e.details ?? null, raw });
}

/** Message affichable pour n'importe quelle erreur capturée. */
export function errorMessage(e: unknown): string {
  if (e instanceof DataError) return e.message;
  return FRIENDLY.unknown;
}

// --- Déballage des réponses supabase-js -------------------------------------------------------

type Response = { data: unknown; error: ErrorLike | null };

// Le type de retour est dérivé de la réponse complète (R['data']) plutôt que d'un paramètre T :
// la réponse supabase-js est une union succès | échec (data: null) et l'inférence de T y retient
// le `null` de la branche d'échec (→ never après NonNullable). Ici NonNullable écarte ce null.

/** Exige une donnée : lève DataError sur erreur ou absence de ligne. */
export async function unwrap<R extends Response>(query: PromiseLike<R>): Promise<NonNullable<R['data']>> {
  const { data, error } = await query;
  if (error) throw toDataError(error);
  if (data === null || data === undefined) throw new DataError(FRIENDLY.not_found, 'not_found');
  return data as NonNullable<R['data']>;
}

/** Donnée facultative (`maybeSingle`) : null est un résultat valide. */
export async function unwrapMaybe<R extends Response>(query: PromiseLike<R>): Promise<NonNullable<R['data']> | null> {
  const { data, error } = await query;
  if (error) throw toDataError(error);
  return (data ?? null) as NonNullable<R['data']> | null;
}

/** Liste : une réponse sans donnée vaut liste vide. */
export async function unwrapList<R extends { data: readonly unknown[] | null; error: ErrorLike | null }>(
  query: PromiseLike<R>,
): Promise<NonNullable<R['data']>> {
  const { data, error } = await query;
  if (error) throw toDataError(error);
  return (data ?? []) as NonNullable<R['data']>;
}

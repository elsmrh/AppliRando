// Utilitaires de dates calendrier (YYYY-MM-DD) sans décalage de fuseau horaire ni dépendance Intl.

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const WEEKDAYS_SHORT = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];

/** Parse une date ISO « YYYY-MM-DD » en UTC midi pour éviter tout glissement de jour local. */
export function parseIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month, day, 12, 0, 0));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month || d.getUTCDate() !== day) return null;
  return d;
}

export function toIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  d.setUTCDate(d.getUTCDate() + days);
  return toIsoDate(d);
}

/** Prochain samedi au format JJ/MM/AAAA (pratique pour pré-remplir une nouvelle sortie). */
export function upcomingWeekendFrench(): { startFr: string; endFr: string } {
  const now = new Date();
  const base = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0));
  const dayOfWeek = base.getUTCDay(); // 0 = dim, 6 = sam
  const daysUntilSat = dayOfWeek === 6 ? 7 : (6 - dayOfWeek + 7) % 7;
  base.setUTCDate(base.getUTCDate() + daysUntilSat);
  const startIso = toIsoDate(base);
  const endIso = addDaysIso(startIso, 1);
  return { startFr: isoToFrenchInput(startIso), endFr: isoToFrenchInput(endIso) };
}

/** Convertit « 2026-06-14 » → « 14/06/2026 ». */
export function isoToFrenchInput(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Accepte « JJ/MM/AAAA » ou « AAAA-MM-JJ » et renvoie une date ISO valide ou un message d'erreur. */
export function parseUserDateInput(raw: string, label: string): { iso: string | null; error: string | null } {
  const clean = raw.trim();
  if (!clean) return { iso: null, error: `${label} requise.` };

  let isoCandidate = clean;
  const fr = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(clean);
  if (fr) {
    const day = fr[1].padStart(2, '0');
    const month = fr[2].padStart(2, '0');
    isoCandidate = `${fr[3]}-${month}-${day}`;
  }

  const parsed = parseIsoDate(isoCandidate);
  if (!parsed) {
    return { iso: null, error: `${label} invalide (format JJ/MM/AAAA).` };
  }
  return { iso: toIsoDate(parsed), error: null };
}

/** Différence entière en jours calendrier (b - a). */
export function diffDays(aIso: string, bIso: string): number {
  const a = parseIsoDate(aIso);
  const b = parseIsoDate(bIso);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/** Durée inclusive (« 1 jour », « 2 jours »). */
export function formatDurationDays(startIso: string, endIso: string): string {
  const days = Math.max(1, diffDays(startIso, endIso) + 1);
  return days === 1 ? '1 jour' : `${days} jours`;
}

/** Date courte (« 12 oct. »). */
export function formatShortDate(iso: string): string {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
}

/** Date avec jour abrégé (« Sam. 14 juin »). */
export function formatWeekdayShortDate(iso: string): string {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  return `${WEEKDAYS_SHORT[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
}

/** Plage lisible (« 12 – 14 juin » ou « 12 oct. » si 1 jour). */
export function formatDateRange(startIso: string, endIso: string): string {
  if (startIso === endIso) return formatShortDate(startIso);
  const s = parseIsoDate(startIso);
  const e = parseIsoDate(endIso);
  if (!s || !e) return `${startIso} – ${endIso}`;
  if (s.getUTCMonth() === e.getUTCMonth() && s.getUTCFullYear() === e.getUTCFullYear()) {
    return `${s.getUTCDate()} – ${e.getUTCDate()} ${MONTHS_SHORT[e.getUTCMonth()]}`;
  }
  return `${formatShortDate(startIso)} – ${formatShortDate(endIso)}`;
}

/** Badge compte à rebours pour les projets à venir (« Aujourd'hui », « Demain », « Dans 4 jours », « Dans 3 semaines »). */
export function formatCountdownLabel(startIso: string, endIso: string): string {
  const today = todayIsoDate();
  const untilStart = diffDays(today, startIso);
  const untilEnd = diffDays(today, endIso);

  if (untilStart < 0 && untilEnd >= 0) return 'En cours';
  if (untilStart === 0) return "Aujourd'hui";
  if (untilStart === 1) return 'Demain';
  if (untilStart < 0) return formatShortDate(startIso);
  if (untilStart < 14) return `Dans ${untilStart} jours`;
  const weeks = Math.round(untilStart / 7);
  if (weeks < 9) return `Dans ${weeks} semaines`;
  const months = Math.max(2, Math.round(untilStart / 30));
  return `Dans ${months} mois`;
}

/** Altitude formatée avec espace de milliers (« 2 352 m »). */
export function formatAltitude(meters: number): string {
  const rounded = Math.round(meters);
  const formatted = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${formatted} m`;
}

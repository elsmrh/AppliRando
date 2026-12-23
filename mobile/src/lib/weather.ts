import type { CategoryIndex } from '@/lib/categories';
import { rootCategoryId } from '@/lib/categories';
import { diffDays, todayIsoDate } from '@/lib/projectDates';
import type { Project, ProjectItem, ProjectWeatherForecast, WeatherGearRule } from '@/types/models';

/** Durée de validité du cache météo avant rafraîchissement automatique (3 heures). */
export const WEATHER_TTL_MS = 3 * 60 * 60 * 1000;

/** Vrai si la sortie chevauche la fenêtre Open-Meteo Forecast (aujourd'hui à J+15 inclus, soit 16 jours). */
export function isWithinWeatherWindow(startDate: string, endDate: string): boolean {
  const today = todayIsoDate();
  const daysUntilStart = diffDays(today, startDate);
  const daysUntilEnd = diffDays(today, endDate);
  return daysUntilEnd >= 0 && daysUntilStart <= 15;
}

/** Indique si la fiche projet doit lancer automatiquement un rafraîchissement météo (cache vide ou > 3 h). */
export function shouldAutoFetchWeather(
  project: Pick<Project, 'location_name' | 'start_date' | 'end_date' | 'status' | 'weather_last_fetched_at'>,
  forecastsCount: number,
): boolean {
  if (project.status === 'completed' || project.status === 'cancelled') return false;
  if (!project.location_name?.trim()) return false;
  if (!isWithinWeatherWindow(project.start_date, project.end_date)) return false;
  if (forecastsCount === 0) return true;
  if (!project.weather_last_fetched_at) return true;
  const fetchedMs = Date.parse(project.weather_last_fetched_at);
  if (Number.isNaN(fetchedMs)) return true;
  return Date.now() - fetchedMs > WEATHER_TTL_MS;
}

export type WeatherSummary = {
  forecastDate: string | null;
  dominantWeatherCode: number | null;
  minTempC: number | null;
  maxTempC: number | null;
  apparentMinTempC: number | null;
  maxPrecipProb: number | null;
  maxPrecipMm: number | null;
  maxSnowCm: number | null;
  maxWindKmh: number | null;
  maxGustKmh: number | null;
  maxUvIndex: number | null;
  conditionLabel: string;
  conditionKind: 'sun' | 'cloud' | 'rain' | 'snow' | 'storm';
  badgeLabel: string | null;
};

export function weatherCodeMeta(code: number | null): { label: string; kind: WeatherSummary['conditionKind'] } {
  if (code === null) return { label: 'Variable', kind: 'cloud' };
  if (code === 0 || code === 1) return { label: 'Ensoleillé', kind: 'sun' };
  if (code === 2 || code === 3 || code === 45 || code === 48) return { label: 'Nuageux', kind: 'cloud' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Neige', kind: 'snow' };
  if (code >= 95) return { label: 'Orage', kind: 'storm' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Averse', kind: 'rain' };
  return { label: 'Variable', kind: 'cloud' };
}

function maxNullable(values: (number | null | undefined)[]): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return nums.length > 0 ? Math.max(...nums) : null;
}

function minNullable(values: (number | null | undefined)[]): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return nums.length > 0 ? Math.min(...nums) : null;
}

/** Synthétise les prévisions journalières d'une sortie (extrêmes thermiques, pluie, vent, code dominant). */
export function summarizeForecasts(forecasts: readonly ProjectWeatherForecast[]): WeatherSummary | null {
  if (forecasts.length === 0) return null;

  const minTempC = minNullable(forecasts.map((f) => f.temp_min_c));
  const maxTempC = maxNullable(forecasts.map((f) => f.temp_max_c));
  const apparentMinTempC = minNullable(forecasts.map((f) => f.apparent_temp_min_c));
  const maxPrecipProb = maxNullable(forecasts.map((f) => f.precip_probability));
  const maxPrecipMm = maxNullable(forecasts.map((f) => f.precip_mm));
  const maxSnowCm = maxNullable(forecasts.map((f) => f.snowfall_cm));
  const maxWindKmh = maxNullable(forecasts.map((f) => f.wind_kmh));
  const maxGustKmh = maxNullable(forecasts.map((f) => f.gust_kmh));
  const maxUvIndex = maxNullable(forecasts.map((f) => f.uv_index));

  // Priorise le code météo le plus contraignant de la sortie (orage > neige > pluie > nuage > soleil).
  const worstCode = maxNullable(forecasts.map((f) => f.weather_code));
  const meta = weatherCodeMeta(worstCode);

  const badgeLabel =
    minTempC !== null && maxTempC !== null
      ? `${Math.round(minTempC)}°C / ${Math.round(maxTempC)}°C · ${meta.label}`
      : meta.label;

  return {
    forecastDate: forecasts[0]?.forecast_date ?? null,
    dominantWeatherCode: worstCode,
    minTempC,
    maxTempC,
    apparentMinTempC,
    maxPrecipProb,
    maxPrecipMm,
    maxSnowCm,
    maxWindKmh,
    maxGustKmh,
    maxUvIndex,
    conditionLabel: meta.label,
    conditionKind: meta.kind,
    badgeLabel,
  };
}

function compareMetric(value: number, op: WeatherGearRule['operator'], threshold: number): boolean {
  switch (op) {
    case 'lt':
      return value < threshold;
    case 'lte':
      return value <= threshold;
    case 'gt':
      return value > threshold;
    case 'gte':
      return value >= threshold;
  }
}

/**
 * Évalue les règles `weather_gear_rules` en intégrant le décalage `cold_sensitivity_offset_c`
 * sur les métriques de froid (`temp_min_c`, `apparent_temp_min_c`).
 * Un utilisateur Frileux (+2°C) ressent 2°C comme 0°C : ses règles froid se déclenchent 2°C plus tôt.
 */
export function evaluateTriggeredRules(
  summary: WeatherSummary | null,
  rules: readonly WeatherGearRule[],
  coldOffsetC: number,
): WeatherGearRule[] {
  if (!summary) return [];

  const matched = rules.filter((rule) => {
    if (!rule.is_active) return false;
    let val: number | null = null;
    switch (rule.metric) {
      case 'temp_min_c':
        val = summary.minTempC !== null ? summary.minTempC - coldOffsetC : null;
        break;
      case 'apparent_temp_min_c':
        val =
          summary.apparentMinTempC !== null
            ? summary.apparentMinTempC - coldOffsetC
            : summary.minTempC !== null
              ? summary.minTempC - coldOffsetC
              : null;
        break;
      case 'temp_max_c':
        val = summary.maxTempC;
        break;
      case 'precip_probability':
        val = summary.maxPrecipProb;
        break;
      case 'precip_mm':
        val = summary.maxPrecipMm;
        break;
      case 'snowfall_cm':
        val = summary.maxSnowCm;
        break;
      case 'wind_kmh':
        val = summary.maxWindKmh;
        break;
      case 'gust_kmh':
        val = summary.maxGustKmh;
        break;
      case 'uv_index':
        val = summary.maxUvIndex;
        break;
    }
    if (val === null) return false;
    return compareMetric(val, rule.operator, rule.threshold);
  });

  return matched.sort((a, b) => {
    if (a.priority === b.priority) return a.id - b.id;
    return a.priority === 'required' ? -1 : 1;
  });
}

/** Indique si un objet de la checklist répond à une règle météo (lien direct ou catégorie compatible). */
export function isItemWeatherRecommended(
  item: Pick<ProjectItem, 'suggested_by_rule_id' | 'category_id'>,
  triggeredRules: readonly WeatherGearRule[],
  categoryIndex: CategoryIndex,
): boolean {
  if (item.suggested_by_rule_id !== null) return true;
  if (item.category_id === null || triggeredRules.length === 0) return false;

  const itemRoot = rootCategoryId(item.category_id, categoryIndex);
  return triggeredRules.some((r) => {
    if (r.category_id === item.category_id) return true;
    const ruleRoot = rootCategoryId(r.category_id, categoryIndex);
    return itemRoot !== null && itemRoot === ruleRoot && r.category_id === itemRoot;
  });
}

function coldProfileName(offset: number): string {
  if (offset > 0) return `Frileux (+${offset}°C)`;
  if (offset < 0) return `Peu frileux (${offset}°C)`;
  return 'Normal (0°C)';
}

/** Génère l'alerte personnalisée (pilule flottante) croisant météo, sensibilité au froid et règles matériel. */
export function buildPersonalizedWeatherAdvice(
  summary: WeatherSummary | null,
  triggeredRules: readonly WeatherGearRule[],
  coldOffsetC: number,
  maxAltitudeM: number | null,
): string {
  const profileTag = coldProfileName(coldOffsetC);

  if (summary && summary.minTempC !== null) {
    const comfortBagTemp = Math.round(summary.minTempC - coldOffsetC);
    const hasRainOrWindRule = triggeredRules.some(
      (r) => r.metric === 'precip_probability' || r.metric === 'precip_mm' || r.metric === 'gust_kmh' || r.metric === 'wind_kmh',
    );
    if (comfortBagTemp <= 12) {
      return hasRainOrWindRule
        ? `${profileTag} : prévoir un duvet confort ${comfortBagTemp}°C et une veste imperméable.`
        : `${profileTag} : prévoir un duvet confort ${comfortBagTemp}°C et une couche isolante.`;
    }
    const topRule = triggeredRules[0]?.message;
    return topRule ? `${profileTag} : ${topRule}` : `${profileTag} : conditions douces prévues (min. ${Math.round(summary.minTempC)}°C).`;
  }

  if (maxAltitudeM !== null && maxAltitudeM >= 1800) {
    return `${profileTag} · ${maxAltitudeM} m : prévoir une couche isolante et une veste coupe-vent en altitude.`;
  }

  return `${profileTag} : vos seuils de froid et alertes matériel s’ajusteront dès réception de la météo.`;
}

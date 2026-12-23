// Supabase Edge Function (Deno) — `fetch-project-weather`
// Géocode le lieu d'un projet si besoin via Open-Meteo Geocoding, récupère les prévisions
// journalières Open-Meteo Forecast ajustées à l'altitude (`max_altitude_m` + `models=best_match`)
// et met à jour `project_weather_forecasts` via service_role.

import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type RequestBody = {
  projectId?: string;
  project_id?: string;
};

type GeocodingResult = {
  results?: {
    name: string;
    latitude: number;
    longitude: number;
  }[];
};

type OpenMeteoDailyResponse = {
  elevation?: number;
  daily?: {
    time?: string[];
    temperature_2m_min?: (number | null)[];
    temperature_2m_max?: (number | null)[];
    apparent_temperature_min?: (number | null)[];
    precipitation_sum?: (number | null)[];
    precipitation_probability_max?: (number | null)[];
    snowfall_sum?: (number | null)[];
    wind_speed_10m_max?: (number | null)[];
    wind_gusts_10m_max?: (number | null)[];
    uv_index_max?: (number | null)[];
    weather_code?: (number | null)[];
    sunrise?: (string | null)[];
    sunset?: (string | null)[];
  };
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function geocodeLocation(rawLocation: string): Promise<{ latitude: number; longitude: number } | null> {
  const candidates = Array.from(
    new Set([rawLocation.trim(), rawLocation.split(',')[0]?.trim() ?? ''].filter((s) => s.length >= 2)),
  );

  for (const term of candidates) {
    const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.searchParams.set('name', term);
    url.searchParams.set('count', '1');
    url.searchParams.set('language', 'fr');
    url.searchParams.set('format', 'json');

    const res = await fetch(url.toString());
    if (!res.ok) continue;
    const payload = (await res.json()) as GeocodingResult;
    const hit = payload.results?.[0];
    if (hit && Number.isFinite(hit.latitude) && Number.isFinite(hit.longitude)) {
      return { latitude: hit.latitude, longitude: hit.longitude };
    }
  }
  return null;
}

function todayUtcMiddayMs(): number {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12, 0, 0);
}

function addDaysFromTodayIso(offsetDays: number): string {
  const d = new Date(todayUtcMiddayMs() + offsetDays * 86_400_000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function diffDaysFromTodayUtc(isoDate: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return 0;
  const target = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  return Math.round((target - todayUtcMiddayMs()) / 86_400_000);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
      return jsonResponse({ error: 'Variables Supabase manquantes côté Edge Function.' }, 500);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Jeton d’authentification manquant.' }, 401);
    }

    // 1. Vérification du JWT et de l'appartenance au projet via la RLS utilisateur.
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) {
      return jsonResponse({ error: 'Session invalide ou expirée.' }, 401);
    }

    const body = (await req.json().catch(() => ({}))) as RequestBody;
    const projectId = (body.projectId ?? body.project_id ?? '').trim();
    if (!projectId) {
      return jsonResponse({ error: 'Identifiant du projet requis.' }, 400);
    }

    const { data: project, error: projectErr } = await userClient
      .from('projects')
      .select('id, location_name, latitude, longitude, max_altitude_m, start_date, end_date')
      .eq('id', projectId)
      .maybeSingle();

    if (projectErr || !project) {
      return jsonResponse({ error: 'Projet introuvable ou accès non autorisé.' }, 403);
    }

    // 2. Vérification de la fenêtre Open-Meteo (sorties passées ou > J+16).
    const daysUntilStart = diffDaysFromTodayUtc(project.start_date);
    const daysUntilEnd = diffDaysFromTodayUtc(project.end_date);

    if (daysUntilEnd < 0) {
      return jsonResponse({
        updated: false,
        reason: 'past_trip',
        forecasts: [],
        message: 'Cette sortie est passée : les prévisions Open-Meteo ne couvrent que les sorties à venir.',
      });
    }

    if (daysUntilStart > 15) {
      return jsonResponse({
        updated: false,
        reason: 'out_of_range',
        forecasts: [],
        message: 'Prévisions disponibles à partir de J-16 avant le départ.',
      });
    }

    // Bornage propre dans la fenêtre [aujourd'hui, J+15] si la sortie est en cours ou déborde de J+15.
    const queryStartDate = daysUntilStart < 0 ? addDaysFromTodayIso(0) : project.start_date;
    const queryEndDate = daysUntilEnd > 15 ? addDaysFromTodayIso(15) : project.end_date;

    // 3. Résolution des coordonnées GPS (existantes ou géocodage Open-Meteo).
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);
    let latitude: number | null = project.latitude;
    let longitude: number | null = project.longitude;

    if (latitude === null || longitude === null) {
      if (!project.location_name?.trim()) {
        return jsonResponse({
          updated: false,
          reason: 'missing_location',
          forecasts: [],
          message: 'Renseignez un lieu sur la sortie pour récupérer la météo locale.',
        });
      }
      const coords = await geocodeLocation(project.location_name);
      if (!coords) {
        return jsonResponse({
          updated: false,
          reason: 'location_not_found',
          forecasts: [],
          message: `Lieu « ${project.location_name} » introuvable sur Open-Meteo — précisez la commune ou le massif.`,
        });
      }
      latitude = coords.latitude;
      longitude = coords.longitude;

      await adminClient
        .from('projects')
        .update({ latitude, longitude })
        .eq('id', project.id);
    }

    // 4. Appel Open-Meteo Forecast ajusté à l'altitude du projet (`max_altitude_m`) + `models=best_match`.
    const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
    forecastUrl.searchParams.set('latitude', String(latitude));
    forecastUrl.searchParams.set('longitude', String(longitude));
    forecastUrl.searchParams.set('models', 'best_match');
    if (project.max_altitude_m !== null && Number.isFinite(project.max_altitude_m)) {
      forecastUrl.searchParams.set('elevation', String(Math.round(project.max_altitude_m)));
    }
    forecastUrl.searchParams.set(
      'daily',
      [
        'temperature_2m_min',
        'temperature_2m_max',
        'apparent_temperature_min',
        'precipitation_sum',
        'precipitation_probability_max',
        'snowfall_sum',
        'wind_speed_10m_max',
        'wind_gusts_10m_max',
        'uv_index_max',
        'weather_code',
        'sunrise',
        'sunset',
      ].join(','),
    );
    forecastUrl.searchParams.set('timezone', 'auto');
    forecastUrl.searchParams.set('start_date', queryStartDate);
    forecastUrl.searchParams.set('end_date', queryEndDate);

    const weatherRes = await fetch(forecastUrl.toString());
    if (!weatherRes.ok) {
      return jsonResponse({
        updated: false,
        reason: 'provider_error',
        forecasts: [],
        message: 'Open-Meteo est temporairement indisponible — réessayez dans un instant.',
      });
    }

    const weatherJson = (await weatherRes.json()) as OpenMeteoDailyResponse;
    const dates = weatherJson.daily?.time ?? [];
    if (dates.length === 0) {
      return jsonResponse({
        updated: false,
        reason: 'empty_forecast',
        forecasts: [],
        message: 'Aucune prévision retournée pour ces dates.',
      });
    }

    const fetchedAt = new Date().toISOString();
    const rows = dates.map((forecastDate, idx) => ({
      project_id: project.id,
      forecast_date: forecastDate,
      provider: 'open-meteo',
      temp_min_c: weatherJson.daily?.temperature_2m_min?.[idx] ?? null,
      temp_max_c: weatherJson.daily?.temperature_2m_max?.[idx] ?? null,
      apparent_temp_min_c: weatherJson.daily?.apparent_temperature_min?.[idx] ?? null,
      precip_mm: weatherJson.daily?.precipitation_sum?.[idx] ?? null,
      precip_probability:
        weatherJson.daily?.precipitation_probability_max?.[idx] !== null &&
        weatherJson.daily?.precipitation_probability_max?.[idx] !== undefined
          ? Math.round(weatherJson.daily.precipitation_probability_max[idx] as number)
          : null,
      snowfall_cm: weatherJson.daily?.snowfall_sum?.[idx] ?? null,
      wind_kmh: weatherJson.daily?.wind_speed_10m_max?.[idx] ?? null,
      gust_kmh: weatherJson.daily?.wind_gusts_10m_max?.[idx] ?? null,
      uv_index: weatherJson.daily?.uv_index_max?.[idx] ?? null,
      weather_code: weatherJson.daily?.weather_code?.[idx] ?? null,
      sunrise: weatherJson.daily?.sunrise?.[idx] ?? null,
      sunset: weatherJson.daily?.sunset?.[idx] ?? null,
      fetched_at: fetchedAt,
    }));

    // 5. Écriture via service_role dans `project_weather_forecasts` + horodatage `projects`.
    const { data: savedRows, error: upsertErr } = await adminClient
      .from('project_weather_forecasts')
      .upsert(rows, { onConflict: 'project_id,forecast_date' })
      .select('*');

    if (upsertErr) {
      return jsonResponse({ error: upsertErr.message }, 500);
    }

    await adminClient
      .from('projects')
      .update({ weather_last_fetched_at: fetchedAt })
      .eq('id', project.id);

    const altitudeSuffix =
      project.max_altitude_m !== null ? ` (ajustées à ${Math.round(project.max_altitude_m)} m)` : '';

    return jsonResponse({
      updated: true,
      elevationM: weatherJson.elevation ?? project.max_altitude_m,
      forecasts: savedRows ?? rows,
      message: `Prévisions météo mises à jour${altitudeSuffix} ✓`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur interne météo.';
    return jsonResponse({ error: message }, 500);
  }
});

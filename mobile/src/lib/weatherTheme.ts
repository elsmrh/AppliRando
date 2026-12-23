import type { ImageSourcePropType } from 'react-native';

// Imports statiques obligatoires pour le bundler Metro (iOS, Android et Web).
const BG_SUNNY = require('../../assets/weather/sunny.png');
const BG_CLOUDY = require('../../assets/weather/cloudy.png');
const BG_RAIN = require('../../assets/weather/rain.png');
const BG_SNOW = require('../../assets/weather/snow.png');
const BG_STORM = require('../../assets/weather/storm.png');

export type WeatherVariant = 'sunny' | 'cloudy' | 'rain' | 'snow' | 'storm';

export type WeatherTheme = {
  variant: WeatherVariant;
  source: ImageSourcePropType;
  /** Vrai pour les fonds sombres (`rain`, `storm`) nécessitant un voile `bg-black/30` et du texte blanc `#FFFFFF`. */
  isDarkBg: boolean;
  label: string;
};

const THEMES: Record<WeatherVariant, WeatherTheme> = {
  sunny: {
    variant: 'sunny',
    source: BG_SUNNY,
    isDarkBg: false,
    label: 'Ensoleillé',
  },
  cloudy: {
    variant: 'cloudy',
    source: BG_CLOUDY,
    isDarkBg: false,
    label: 'Nuageux',
  },
  rain: {
    variant: 'rain',
    source: BG_RAIN,
    isDarkBg: true,
    label: 'Averses',
  },
  snow: {
    variant: 'snow',
    source: BG_SNOW,
    isDarkBg: false,
    label: 'Neige',
  },
  storm: {
    variant: 'storm',
    source: BG_STORM,
    isDarkBg: true,
    label: 'Orage',
  },
};

/**
 * Mappe un `weather_code` WMO Open-Meteo (ou `null` si aucune prévision n'est encore chargée)
 * vers le fond alpin et le thème de contraste correspondants :
 *  - 0, 1         → sunny.png  (clair)
 *  - 2, 3, 45, 48 → cloudy.png (clair)
 *  - 51–67, 80–82 → rain.png   (sombre)
 *  - 71–77, 85, 86→ snow.png   (clair)
 *  - 95, 96, 99   → storm.png  (sombre)
 *  - défaut / null→ cloudy.png (clair)
 */
export function resolveWeatherTheme(weatherCode: number | null | undefined): WeatherTheme {
  if (weatherCode === null || weatherCode === undefined || !Number.isFinite(weatherCode)) {
    return THEMES.cloudy;
  }
  const code = Math.round(weatherCode);

  if (code === 0 || code === 1) return THEMES.sunny;
  if (code === 2 || code === 3 || code === 45 || code === 48) return THEMES.cloudy;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return THEMES.rain;
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return THEMES.snow;
  if (code === 95 || code === 96 || code === 99 || code >= 95) return THEMES.storm;

  return THEMES.cloudy;
}

import { palette } from './palette';

export { palette };

/** Rôles sémantiques "Outdoor Lumineux" : les écrans utilisent ces noms, jamais les codes hexadécimaux. */
export const colors = {
  background: palette.mineral[100],
  backgroundDeep: palette.mineral[50],
  surface: palette.mineral[50],
  surfaceRaised: palette.mineral[150],
  border: palette.mineral[200],
  borderStrong: palette.mineral[300],
  text: palette.mineral[900],
  textMuted: palette.mineral[500],
  textDisabled: palette.mineral[400],
  primary: palette.safety[500], // Orange Balise
  onPrimary: palette.mineral[50], // blanc pur sur Orange Balise
  brand: palette.forest[700], // Vert Forêt profond (#1B4332)
  brandSoft: palette.forest[500],
  brandTint: palette.forest[50], // Vert Sauge pastel (#E6F2EC)
  success: palette.forest[500],
  warning: palette.amber[500],
  info: palette.sky[500],
  danger: palette.danger[500],
} as const;

export const radii = { sm: 8, md: 12, lg: 16, xl: 24, full: 999 } as const;

/**
 * Balise — Palette "Outdoor Lumineux" (source unique de vérité des couleurs).
 * Consommée par tailwind.config.js (classes NativeWind) ET par le code TS
 * (icônes, StatusBar, navigation) via src/theme/index.ts.
 *
 * Fichier CommonJS volontairement : tailwind.config.js ne sait pas lire du TypeScript.
 */
const palette = {
  // Vert Forêt & Sauge — identité, synthèse casier, succès
  forest: {
    50: '#E6F2EC', // sauge pastel (badges catégorie / niveau)
    100: '#D1E7DC',
    200: '#A3CFC0',
    300: '#6AA789',
    400: '#3E8663',
    500: '#2D6A4F',
    600: '#23543E',
    700: '#1B4332', // vert forêt profond (carte synthèse, chip Tout, avatar)
    800: '#143326',
    900: '#0E241B',
  },
  // Orange Balise — CTA principaux (texte blanc), onglet actif, focus
  safety: {
    50: '#FFF7ED',
    100: '#FFEDD5',
    200: '#FED7AA',
    300: '#FDBA74',
    400: '#F96302',
    500: '#EA580C', // action principale
    600: '#C2410C', // état pressé
    700: '#9A3412',
  },
  // Neutres minéraux clairs légèrement teintés de vert
  mineral: {
    50: '#FFFFFF', // cartes / surfaces pures
    100: '#F6F7F4', // fond d'écran principal
    150: '#EEF1EC', // champs / surfaces secondaires
    200: '#E6EAE4', // bordure fine
    300: '#D2D9CF', // bordure forte / points inactifs
    400: '#8B9890', // texte désactivé / placeholder
    500: '#5C6B62', // texte secondaire gris ardoise
    600: '#3B4941',
    800: '#1F2B24',
    900: '#131D17', // texte principal anthracite
    950: '#0B110D', // caméra / masques sombres
  },
  // Accents pastel par catégorie / statut
  amber: {
    50: '#FFFBEB',
    100: '#FEF3C7', // fond "sans poids" / "en attente" / cuisine
    200: '#FDE68A',
    400: '#F59E0B', // étoile favori dorée
    500: '#D97706', // icône ambre
    700: '#B45309', // texte ambre contrasté
  },
  sky: {
    50: '#F0F9FF',
    100: '#E0F2FE', // fond "Prêtable" / vêtements / météo
    200: '#BAE6FD',
    500: '#0284C7', // icône / texte bleu ciel
    700: '#0369A1',
  },
  danger: {
    50: '#FEF2F2',
    100: '#FEE2E2', // fond erreur / badge refusée
    200: '#FECACA',
    400: '#EF4444',
    500: '#DC2626', // rouge principal
    600: '#B91C1C',
  },
};

module.exports = { palette };

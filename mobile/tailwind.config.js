const { palette } = require('./src/theme/palette');

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        forest: palette.forest,
        safety: palette.safety,
        mineral: palette.mineral,
        amber: palette.amber,
        sky: palette.sky,
        danger: palette.danger,
        // Alias sémantiques (miroir de src/theme/index.ts)
        background: palette.mineral[100],
        surface: { DEFAULT: palette.mineral[50], raised: palette.mineral[150] },
        border: { DEFAULT: palette.mineral[200], strong: palette.mineral[300] },
        content: { DEFAULT: palette.mineral[900], muted: palette.mineral[500], disabled: palette.mineral[400] },
        primary: { DEFAULT: palette.safety[500], pressed: palette.safety[600], on: palette.mineral[50] },
        brand: { DEFAULT: palette.forest[700], soft: palette.forest[500], tint: palette.forest[50] },
      },
      borderRadius: {
        card: '16px',
        field: '14px',
      },
      fontSize: {
        display: ['34px', { lineHeight: '40px', fontWeight: '800' }],
        title: ['26px', { lineHeight: '32px', fontWeight: '700' }],
        heading: ['20px', { lineHeight: '26px', fontWeight: '700' }],
        body: ['16px', { lineHeight: '24px' }],
        label: ['14px', { lineHeight: '20px', fontWeight: '600' }],
        caption: ['12px', { lineHeight: '16px' }],
      },
    },
  },
  plugins: [],
};

// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'dist-check/*', '.expo/*'],
  },
  {
    rules: {
      // Textes en français pleins d'apostrophes : en React Native elles sont inoffensives
      // (la règle protège des balises HTML mal formées, inexistantes ici).
      'react/no-unescaped-entities': 'off',
    },
  },
]);

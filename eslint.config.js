// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
    rules: {
      // TypeScript's tsconfig paths are the source of truth for Expo aliases.
      'import/no-unresolved': ['error', { ignore: ['^@/'] }],
    },
  }
]);

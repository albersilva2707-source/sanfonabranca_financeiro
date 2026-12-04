// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // supabase/functions roda em Deno (runtime das Edge Functions), não no app.
    ignores: ['dist/*', 'supabase/functions/**'],
  },
]);

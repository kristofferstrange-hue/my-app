import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    'dist',
    '.wrangler',
    'coverage',
    'playwright-report',
    'test-results',
    'blob-report',
    'worker-configuration.d.ts',
  ]),
  {
    files: ['**/*.{js,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2023,
      globals: { ...globals.node },
    },
  },
  {
    files: ['src/client/**/*.{ts,tsx}', 'src/apps/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest']],
    languageOptions: {
      globals: { ...globals.browser },
    },
  },
  {
    files: ['src/worker/**/*.ts'],
    languageOptions: {
      globals: { ...globals.serviceworker },
    },
  },
  {
    // `declare global { namespace Cloudflare { ... } }` is how Workers env types are augmented.
    files: ['src/worker/**/*.ts'],
    rules: { '@typescript-eslint/no-namespace': ['error', { allowDeclarations: true }] },
  },
]);

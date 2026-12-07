import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';
import { appVersion } from './config/app-version.ts';
import { previewLocalesOn } from './config/preview-locales.ts';

// Three test projects, picked by file location / extension:
//
// | project | files                                   | runtime                              |
// |---------|-----------------------------------------|--------------------------------------|
// | worker  | src/worker/**/*.test.ts                 | workerd via @cloudflare/vitest-plugin, |
// |         |                                         | real local D1 with migrations applied |
// | dom     | src/**/*.test.tsx                       | jsdom (React components)              |
// | unit    | src/**/*.test.ts outside src/worker     | Node (pure logic)                     |
//
// Playwright specs live in e2e/ and are NOT run by Vitest.
export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations');
  const define = {
    __APP_VERSION__: JSON.stringify(appVersion()),
    __PREVIEW_LOCALES_ON__: JSON.stringify(previewLocalesOn(process.env)),
  };

  return {
    test: {
      projects: [
        {
          define,
          test: {
            name: 'unit',
            environment: 'node',
            include: ['src/**/*.test.ts'],
            exclude: ['src/worker/**'],
          },
        },
        {
          define,
          test: {
            name: 'dom',
            environment: 'jsdom',
            include: ['src/**/*.test.tsx'],
          },
        },
        {
          define,
          plugins: [
            // Vitest turns `define` into globalThis assignments in the Node runner, which do not
            // reach workerd. Replace __APP_VERSION__ statically, as `vite build` does. Whole
            // identifier only (\b), so names that merely contain it are left alone. Same-line
            // replacement, so `map: null` keeps the existing line mappings.
            {
              name: 'skillquest:app-version-in-workerd',
              enforce: 'pre',
              transform(code: string, id: string) {
                if (id.includes('/node_modules/') || !code.includes('__APP_VERSION__')) return;
                return {
                  code: code.replace(/\b__APP_VERSION__\b/g, () => define.__APP_VERSION__),
                  map: null,
                };
              },
            },
            cloudflareTest({
              wrangler: { configPath: './wrangler.jsonc' },
              miniflare: {
                bindings: { TEST_MIGRATIONS: migrations },
                // A second, empty D1 only for migration tests (ENH-0036): they apply the
                // migrations step by step with data in between. Never migrated by the setup file.
                d1Databases: { MIGRATION_TEST_DB: 'migration-test-db' },
              },
            }),
          ],
          test: {
            name: 'worker',
            include: ['src/worker/**/*.test.ts'],
            setupFiles: ['./src/worker/test/apply-migrations.ts'],
          },
        },
      ],
    },
  };
});

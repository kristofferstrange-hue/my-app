import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';
import { appVersion } from './config/app-version.ts';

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
  const define = { __APP_VERSION__: JSON.stringify(appVersion()) };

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
            cloudflareTest({
              wrangler: { configPath: './wrangler.jsonc' },
              miniflare: {
                bindings: { TEST_MIGRATIONS: migrations },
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

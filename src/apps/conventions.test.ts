import { describe, expect, it } from 'vitest';

/**
 * Repository conventions that app authors (and everyone else) must follow. Lives here, not in
 * src/shared, because it needs `import.meta.glob` (browser/Vite types only).
 */
describe('conventions', () => {
  it('every source file imports Zod through src/shared/zod.ts (jitless, CSP-safe)', () => {
    const sources = import.meta.glob<string>('/src/**/*.{ts,tsx}', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const direct = Object.entries(sources)
      .filter(([path]) => path !== '/src/shared/zod.ts')
      .filter(([, code]) => /from\s+['"]zod(\/[^'"]*)?['"]/.test(code))
      .map(([path]) => path);
    expect(Object.keys(sources).length).toBeGreaterThan(50);
    expect(direct).toEqual([]);
  });
});

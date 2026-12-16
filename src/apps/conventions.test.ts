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

  // BUG-0022: a sticky "Got it" covered the feedback and the explanation on small screens / with
  // large text. Game buttons stay in the page flow; nothing in a game floats over its text.
  // Read from disk: Vitest turns every CSS import into '' (also with `?raw`). This project has no
  // Node types, hence the small typed view of `node:fs`. Vitest runs from the repository root.
  it('no game CSS uses position: sticky or position: fixed', async () => {
    type Fs = {
      readdirSync(dir: string, options: { recursive: true }): string[];
      readFileSync(path: string, encoding: 'utf8'): string;
    };
    const fs = (await import(/* @vite-ignore */ `node:${'fs'}`)) as Fs;
    const files = fs
      .readdirSync('src/apps', { recursive: true })
      .filter((p) => p.endsWith('.css'))
      .map((p) => `src/apps/${p}`);
    const floating = files.flatMap((path) =>
      Array.from(
        fs
          .readFileSync(path, 'utf8')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .matchAll(/position\s*:\s*(sticky|fixed)\b/gi),
        (m) => `${path}: ${m[0]}`,
      ),
    );
    expect(files.length).toBeGreaterThanOrEqual(5);
    expect(floating).toEqual([]);
  });
});

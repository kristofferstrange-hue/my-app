import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../i18n';
import { AccountRequests } from './AccountRequests';
import { Reports } from './Reports';

// BUG-0048: "Reports (N)" and "Requests (N)" claim a number only once the list has loaded.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const createdAt = '2026-12-17T12:00:00.000Z';
const report = (id: number) => ({
  id,
  username: 'kari',
  kind: 'bug',
  message: `report ${id}`,
  path: '/',
  appId: null,
  lang: 'nb',
  version: 'abc1234',
  screen: '390x844',
  textScale: 100,
  createdAt,
});
const request = (id: number) => ({ id, username: `kid${id}`, language: 'nb', createdAt });

const SECTIONS: [
  name: string,
  element: ReactElement,
  body: (n: number) => unknown,
  text: Record<'en' | 'nb' | 'fr', string>,
][] = [
  [
    'Reports',
    <Reports />,
    (n) => ({ reports: Array.from({ length: n }, (_, i) => report(i + 1)) }),
    { en: 'Reports', nb: 'Meldinger', fr: 'Messages' },
  ],
  [
    'Requests',
    <AccountRequests onApproved={() => {}} />,
    (n) => ({ requests: Array.from({ length: n }, (_, i) => request(i + 1)) }),
    { en: 'Requests', nb: 'Forespørsler', fr: 'Demandes' },
  ],
];

let container: HTMLDivElement;
let root: Root;
/** Answers the section's (held) list request. */
let answer: (status: number, body: unknown) => Promise<void>;

beforeEach(() => {
  let resolve: (res: Response) => void;
  const pending = new Promise<Response>((r) => (resolve = r));
  vi.stubGlobal(
    'fetch',
    vi.fn(() => pending),
  );
  answer = (status, body) =>
    act(async () => {
      resolve(
        new Response(JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json' },
        }),
      );
      await new Promise((r) => setTimeout(r, 0));
    });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe.each(SECTIONS)('%s heading (BUG-0048)', (_name, element, body, text) => {
  const heading = () => container.querySelector('h2')!;
  const render = (lng: 'en' | 'nb' | 'fr') =>
    act(() => root.render(<I18nextProvider i18n={createI18n({ lng })}>{element}</I18nextProvider>));

  it.each(['en', 'nb', 'fr'] as const)(
    'has no number while loading, then the real one (%s)',
    async (lng) => {
      render(lng);
      expect(heading().textContent).toBe(text[lng]);
      await answer(200, body(2));
      expect(heading().textContent).toBe(`${text[lng]} (2)`);
    },
  );

  it('says (0) once an empty list has loaded', async () => {
    render('en');
    await answer(200, body(0));
    expect(heading().textContent).toBe(`${text.en} (0)`);
  });

  it.each(['en', 'nb', 'fr'] as const)('has no number next to a load error (%s)', async (lng) => {
    render(lng);
    await answer(500, { error: { code: 'INTERNAL' } });
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(heading().textContent).toBe(text[lng]);
  });

  it('keeps the focus when the number arrives', async () => {
    render('en');
    heading().focus();
    expect(document.activeElement).toBe(heading());
    await answer(200, body(1));
    expect(heading().textContent).toBe(`${text.en} (1)`);
    expect(document.activeElement).toBe(heading());
  });
});

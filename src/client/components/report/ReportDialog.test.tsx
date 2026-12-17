import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../i18n';
import { ReportButton } from './ReportButton';

// ENH-0057: the "Tell us" button and dialog. Made-up messages only.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;
let answer: [number, unknown];

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  answer = [201, { report: { id: 1 } }];
  fetchMock = vi.fn(async () => {
    const [status, body] = answer;
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function render(lng: 'en' | 'nb' | 'fr' = 'en', path = '/apps/math') {
  act(() =>
    root.render(
      <I18nextProvider i18n={createI18n({ lng })}>
        <MemoryRouter initialEntries={[path]}>
          <p data-testid="round">Question 3 of 10</p>
          <ReportButton />
        </MemoryRouter>
      </I18nextProvider>,
    ),
  );
}

const tellUs = () => container.querySelector<HTMLButtonElement>('[data-testid="report-button"]')!;
const dialog = () => container.querySelector<HTMLDialogElement>('dialog');
const radios = () => [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
const textarea = () => container.querySelector<HTMLTextAreaElement>('textarea')!;
const button = (name: string) => {
  const found = [...container.querySelectorAll('button')].find((b) => b.textContent === name);
  if (!found) throw new Error(`no button "${name}"`);
  return found;
};
const alertText = () => container.querySelector('[role="alert"]')?.textContent ?? null;

async function open() {
  act(() => tellUs().focus());
  await act(async () => tellUs().click());
}

function type(value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(textarea(), value);
    textarea().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function submit() {
  await act(async () => button('Send').click());
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe('ReportButton + ReportDialog (ENH-0057)', () => {
  it('"Tell us" is a real button; it opens a dialog named "Tell us" with focus on the first choice', async () => {
    render();
    expect(tellUs().tagName).toBe('BUTTON');
    expect(tellUs().textContent).toBe('Tell us');
    expect(dialog()).toBeNull();
    await open();
    const d = dialog()!;
    expect(d.hasAttribute('open')).toBe(true);
    const title = document.getElementById(d.getAttribute('aria-labelledby')!);
    expect(title?.textContent).toBe('Tell us');
    expect(radios().map((r) => r.parentElement?.textContent)).toEqual([
      'Something is wrong',
      'I have an idea',
    ]);
    expect(document.activeElement).toBe(radios()[0]);
    expect(radios().every((r) => !r.checked)).toBe(true);
  });

  it('the text box has a label, stops at 500 and shows how many are left', async () => {
    render();
    await open();
    const label = container.querySelector(`label[for="${textarea().id}"]`);
    expect(label?.textContent).toBe('What happened? What is your idea?');
    expect(textarea().maxLength).toBe(500);
    expect(container.querySelector('[data-testid="report-left"]')?.textContent).toBe(
      '500 characters left',
    );
    type('a'.repeat(499));
    expect(container.querySelector('[data-testid="report-left"]')?.textContent).toBe(
      '1 character left',
    );
  });

  it('shows the context it sends: path, language, version, screen, text size', async () => {
    render('nb', '/apps/math');
    await open();
    expect(container.textContent).toContain(
      'Vi sender også: siden, språket, appversjonen og skjermstørrelsen.',
    );
    expect(container.querySelector('[data-testid="report-context"]')?.textContent).toMatch(
      /^\/apps\/math · nb · [0-9A-Za-z.+-]+ · \d+×\d+ · \d+ %$/,
    );
  });

  it('Escape (cancel) and Cancel close it, focus returns to "Tell us", the page is unchanged', async () => {
    render();
    await open();
    type('half written');
    await act(async () => dialog()!.dispatchEvent(new Event('cancel', { cancelable: true })));
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(tellUs());
    expect(container.querySelector('[data-testid="round"]')?.textContent).toBe('Question 3 of 10');
    await open();
    await act(async () => button('Cancel').click());
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(tellUs());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('with no choice, or only spaces, Send shows the hint and sends nothing', async () => {
    render();
    await open();
    type('something');
    await submit();
    expect(alertText()).toBe('Pick one and write a few words.');
    act(() => radios()[1]!.click());
    expect(alertText()).toBeNull();
    type('   \n  ');
    await submit();
    expect(alertText()).toBe('Pick one and write a few words.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends kind, text and context once, then thanks; Close gets focus and closes', async () => {
    render('fr', '/apps/math');
    await open();
    act(() => radios()[0]!.click());
    type('Le bouton ne marche pas');
    await act(async () => button('Envoyer').click());
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(path).toBe('/api/reports');
    expect(init.method).toBe('POST');
    const body = JSON.parse(String(init.body));
    expect(body).toEqual({
      kind: 'bug',
      message: 'Le bouton ne marche pas',
      path: '/apps/math',
      appId: 'math',
      lang: 'fr',
      version: expect.stringMatching(/^[0-9A-Za-z.+-]{1,32}$/),
      screenWidth: expect.any(Number),
      screenHeight: expect.any(Number),
      textScale: expect.any(Number),
    });
    expect(Object.keys(body)).not.toContain('userId');
    const thanks = container.querySelector('[role="status"]');
    expect(thanks?.textContent).toBe('Merci\u202f! Un adulte va le lire.');
    expect(document.activeElement?.textContent).toBe('Fermer');
    await act(async () => button('Fermer').click());
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(tellUs());
  });

  it('429: the friendly "a lot of reports" text; the text is kept', async () => {
    answer = [429, { error: { code: 'RATE_LIMITED', details: { retryAfter: 600 } } }];
    render('nb');
    await open();
    act(() => radios()[1]!.click());
    type('En idé');
    await submit();
    expect(alertText()).toBe('Du har sendt mange meldinger. Prøv igjen senere.');
    expect(textarea().value).toBe('En idé');
  });

  it('429 full: "The report box is full..."', async () => {
    answer = [
      429,
      { error: { code: 'RATE_LIMITED', details: { retryAfter: 3600, reason: 'full' } } },
    ];
    render('en');
    await open();
    act(() => radios()[1]!.click());
    type('An idea');
    await submit();
    expect(alertText()).toBe('The report box is full. Ask a grown-up to read the reports.');
  });

  it('other errors show the common error text', async () => {
    fetchMock.mockImplementationOnce(async () => {
      throw new TypeError('offline');
    });
    render('en');
    await open();
    act(() => radios()[0]!.click());
    type('Broken');
    await submit();
    expect(alertText()).not.toBeNull();
    expect(dialog()).not.toBeNull();
  });
});

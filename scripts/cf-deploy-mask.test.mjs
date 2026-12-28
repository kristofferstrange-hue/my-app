// BUG-0045: the app's public address must not show in the public GitHub logs, step names, job
// summaries or artifacts. Runs cf-deploy.mjs against a mock Cloudflare API, plus static checks of
// the workflows. Uses the made-up subdomain `example`; never put the real one here.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HOST = 'skillquest-staging.example.workers.dev';
const MASKS = ['example', HOST, `https://${HOST}`].map((v) => `::add-mask::${v}`);

describe('cf-deploy.mjs masks the address (mock Cloudflare API)', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'cf-mask-test-'));
  let server;
  let base;
  let subdomainReply;
  let n = 0;

  before(async () => {
    server = createServer((req, res) => {
      const [status, body] = req.url.endsWith('/tokens/verify')
        ? [200, { result: { status: 'active' } }]
        : req.url.endsWith('/workers/subdomain')
          ? subdomainReply
          : [404, {}];
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => {
    server.close();
    rmSync(tmp, { recursive: true, force: true });
  });

  /** Runs one command. `target` is what `wrangler deploy` reported; without it the API is asked. */
  async function run(
    command,
    { target, reply = [200, { result: { subdomain: 'example' } }] } = {},
  ) {
    subdomainReply = reply;
    const file = (name) => join(tmp, `${++n}-${name}`);
    const files = { output: file('output'), summary: file('summary'), deploy: file('deploy') };
    writeFileSync(files.output, '');
    writeFileSync(files.summary, '');
    writeFileSync(
      files.deploy,
      target ? `${JSON.stringify({ type: 'deploy', targets: [target] })}\n` : '',
    );
    const child = spawn(
      process.execPath,
      ['.github/scripts/cf-deploy.mjs', command, '--env', 'staging'],
      {
        cwd: ROOT,
        env: {
          ...process.env,
          CLOUDFLARE_API_TOKEN: 'test-token',
          CLOUDFLARE_ACCOUNT_ID: 'test-account',
          CLOUDFLARE_API_BASE_URL: base,
          WRANGLER_OUTPUT_FILE_PATH: files.deploy,
          GITHUB_OUTPUT: files.output,
          GITHUB_STEP_SUMMARY: files.summary,
        },
      },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    const status = await new Promise((resolve) => child.on('close', resolve));
    const lines = stdout.split('\n').filter(Boolean);
    return {
      status,
      lines,
      // What a reader of the log would see if the masks did nothing.
      rest: lines.filter((l) => !l.startsWith('::add-mask::')).join('\n') + stderr,
      output: readFileSync(files.output, 'utf8'),
      summary: readFileSync(files.summary, 'utf8'),
    };
  }

  test('preflight: masks first, then prints; no address in the text, outputs or summary', async () => {
    const r = await run('preflight');
    assert.equal(r.status, 0, r.rest);
    assert.deepEqual(r.lines.slice(0, 3), MASKS);
    assert.match(r.lines[3], /^Preflight OK/);
    assert.doesNotMatch(r.rest + r.output + r.summary, /example/);
  });

  for (const [source, target] of [
    ['the API', undefined],
    ['the wrangler output', `https://${HOST}`],
  ]) {
    test(`url from ${source}: masks first; the address is only in the step output`, async () => {
      const r = await run('url', { target });
      assert.equal(r.status, 0, r.rest);
      assert.deepEqual(r.lines.slice(0, 3), MASKS);
      assert.equal(r.output, `url=https://${HOST}\n`);
      assert.doesNotMatch(r.rest + r.summary, /example/);
    });
  }

  test('a malformed URL or subdomain fails without being quoted and sets no output', async () => {
    for (const options of [
      { target: `https://${HOST}/some path` },
      { reply: [200, { result: { subdomain: 'example\n::warning::x' } }] },
    ]) {
      const r = await run('url', options);
      assert.equal(r.status, 1);
      assert.match(r.rest, /::error::/);
      assert.doesNotMatch(r.lines.join('\n') + r.rest + r.output + r.summary, /example/);
    }
  });

  test('a Cloudflare error that quotes a workers.dev host is shown without it', async () => {
    const reply = [403, { errors: [{ code: 1, message: `no access to ${HOST}` }] }];
    const r = await run('preflight', { reply });
    assert.equal(r.status, 1);
    assert.match(r.rest, /no access to \*\*\*/);
    assert.doesNotMatch(r.rest, /example/);
  });
});

describe('workflows keep the address out of public places (static checks)', () => {
  const dir = join(ROOT, '.github', 'workflows');
  const read = (name) => readFileSync(join(dir, name), 'utf8').replace(/^\s*#.*\n/gm, '');
  const all = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));

  test('no name uses a url, and no url passes between jobs or workflows', () => {
    for (const name of all) {
      const yml = read(name);
      for (const [line] of yml.matchAll(/^\s*(- )?(run-)?name:.*$/gm)) {
        assert.doesNotMatch(line, /\$\{\{[^}]*url/i, `${name}: ${line.trim()}`);
      }
      assert.doesNotMatch(yml, /(needs|jobs)\.[\w-]+\.outputs\.\w*url/i, name);
      assert.doesNotMatch(yml, /^ {6}\w*url:/im, `${name}: url as a job or workflow output`);
    }
  });

  const smoke = read('_deploy.yml').split(/^ {2}smoke:\n/m)[1];

  test('the smoke job resolves the address itself, before the suite, and uploads nothing', () => {
    const resolve = smoke.indexOf('cf-deploy.mjs url --env "$TARGET_ENV"');
    assert.ok(resolve > 0 && resolve < smoke.indexOf('- name: Run smoke suite\n'));
    assert.match(smoke, /BASE_URL: \$\{\{ steps\.url\.outputs\.url \}\}/);
    assert.match(smoke, /EXPECTED_VERSION: \$\{\{ needs\.deploy\.outputs\.version \}\}/);
    assert.doesNotMatch(smoke, /upload-artifact/);
    // The Cloudflare secrets reach the resolve step only.
    const withSecrets = smoke.split(/^ {6}- /m).filter((step) => step.includes('secrets.'));
    assert.equal(withSecrets.length, 1);
    assert.match(withSecrets[0], /^name: Resolve public URL\n/);
  });

  test('the smoke step fails without an address instead of testing a local server', () => {
    const block = smoke.split('- name: Run smoke suite\n')[1].split('run: |\n')[1];
    const script = block.replace(/^ {10}/gm, '').replace('npm run test:smoke', 'echo SUITE');
    const sh = (BASE_URL) =>
      spawnSync('sh', ['-e', '-c', script], {
        encoding: 'utf8',
        env: { ...process.env, BASE_URL },
      });
    for (const bad of ['', ' ', 'https://', 'http://localhost:4173']) {
      const r = sh(bad);
      assert.equal(r.status, 1, `BASE_URL='${bad}'`);
      assert.match(r.stdout, /::error::/);
      assert.doesNotMatch(r.stdout, /SUITE/);
    }
    const good = sh(`https://${HOST}`);
    assert.equal(good.status, 0, good.stderr);
    assert.match(good.stdout, /SUITE/);
  });
});

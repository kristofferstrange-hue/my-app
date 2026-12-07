// TASK-0045 drift check: the smoke job in .github/workflows/_deploy.yml runs in the official
// mcr.microsoft.com/playwright image. Its tag must equal the @playwright/test version that
// `npm ci` installs (package-lock.json), or the image's browsers do not match the test runner.
// Runs in `npm test`, so a dependabot Playwright bump fails CI until the image tag is bumped too.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('smoke job image tag equals the locked @playwright/test version', () => {
  const lock = JSON.parse(read('package-lock.json'));
  const locked = lock.packages['node_modules/@playwright/test']?.version;
  assert.ok(locked, 'package-lock.json has no node_modules/@playwright/test entry');

  const workflow = read('.github/workflows/_deploy.yml');
  const images = [...workflow.matchAll(/mcr\.microsoft\.com\/playwright:v([0-9][^\s-]*)(-\S+)?/g)];
  assert.equal(images.length, 1, 'expected exactly one Playwright image in _deploy.yml');
  assert.equal(
    images[0][1],
    locked,
    `_deploy.yml uses playwright:v${images[0][1]} but package-lock.json installs ` +
      `@playwright/test ${locked}. Set the image tag to v${locked}-noble.`,
  );

  const spec = JSON.parse(read('package.json')).devDependencies['@playwright/test'];
  assert.equal(spec.replace(/^[\^~]/, ''), locked, 'package.json and package-lock.json disagree');
});

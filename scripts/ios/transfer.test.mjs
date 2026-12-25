import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';

test('the publisher receives exactly the validated IPA from this run', t => {
  const dir = mkdtempSync(join(tmpdir(), 'formulus-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ipa = join(dir, 'Formulus.ipa');
  const env = { ...process.env, RUNNER_TEMP: dir, IOS_HANDOFF_KEY: randomBytes(32).toString('base64'),
    GITHUB_SHA: 'a'.repeat(40), GITHUB_RUN_ID: '123' };
  const run = (mode, overrides) => execFileSync(process.execPath,
    [fileURLToPath(new URL('transfer.mjs', import.meta.url)), mode],
    { env: { ...env, ...overrides }, stdio: 'pipe' });
  const sample = randomBytes(8192);
  writeFileSync(ipa, sample);
  run('seal');
  rmSync(ipa);
  assert.throws(() => run('open', { GITHUB_RUN_ID: '124' }));
  assert.throws(() => run('open', { GITHUB_SHA: 'b'.repeat(40) }));
  run('open');
  assert.deepEqual(readFileSync(ipa), sample);
});

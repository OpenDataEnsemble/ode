// A public repository's workflow artifacts must not expose the signed IPA.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { RUNNER_TEMP, IOS_HANDOFF_KEY, GITHUB_RUN_ID, GITHUB_SHA } = process.env;
const key = Buffer.from(IOS_HANDOFF_KEY, 'base64');
if (key.length !== 32 || !GITHUB_RUN_ID || !GITHUB_SHA) throw new Error('Invalid handoff configuration');
const context = Buffer.from(GITHUB_RUN_ID + ':' + GITHUB_SHA);
const ipa = join(RUNNER_TEMP, 'Formulus.ipa');
const sealed = join(RUNNER_TEMP, 'validated.bin');
if (process.argv[2] === 'seal') {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(context);
  const body = Buffer.concat([cipher.update(readFileSync(ipa)), cipher.final()]);
  writeFileSync(sealed, Buffer.concat([nonce, cipher.getAuthTag(), body]), { flag: 'wx' });
} else if (process.argv[2] === 'open') {
  const data = readFileSync(sealed);
  const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  cipher.setAAD(context);
  cipher.setAuthTag(data.subarray(12, 28));
  writeFileSync(ipa, Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]),
    { mode: 0o600, flag: 'wx' });
} else {
  throw new Error('Expected seal or open');
}

import { setTimeout as pause } from 'node:timers/promises';
import { readScreen, visitField } from './screen.mjs';

const dumpPath = '/sdcard/ode-screen.xml';
const nullRoot = /null root node/i;
const completion = /^UI hier(?:archy|chary) dumped to:\s+\/sdcard\/ode-screen\.xml$/m;

export async function pollScreen(description, find, adb, { now = Date.now, sleep = pause } = {}) {
  const until = now() + 90000;
  let lastField;
  let lastDumpError;
  while (now() < until) {
    await sleep(Math.min(750, until - now()));
    if (now() >= until) break;

    // A successful command must create this attempt's file before it can be read.
    adb('shell', 'rm', '-f', dumpPath);
    if (now() >= until) break;
    let result;
    try {
      result = adb('shell', 'uiautomator', 'dump', dumpPath).toString();
    } catch (error) {
      const output = [error.stdout, error.stderr].join('\n');
      if (error.status !== 137 && !nullRoot.test(output)) throw error;
      lastDumpError = error;
      continue;
    }
    if (nullRoot.test(result) || !completion.test(result)) {
      lastDumpError = new Error(nullRoot.test(result)
        ? 'uiautomator returned a null root'
        : 'uiautomator did not report a completed dump');
      continue;
    }
    if (now() >= until) break;
    const nodes = readScreen(adb('exec-out', 'cat', dumpPath).toString());
    if (now() >= until) break;
    lastDumpError = undefined;
    lastField = visitField(nodes);
    const found = find(nodes);
    if (found) return found;
  }
  const observed = lastField
    ? `; last visit field: ${JSON.stringify(lastField.text)}, focused: ${lastField.focused}`
    : '; no unambiguous visit field in last dump';
  throw new Error('Timed out waiting for ' + description + observed, { cause: lastDumpError });
}

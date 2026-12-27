import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import { app, enterVisitCode, labelled, readScreen, visitField } from './screen.mjs';

if (process.env.GITHUB_ACTIONS !== 'true' || process.env.RUNNER_ENVIRONMENT !== 'github-hosted') {
  throw new Error('Use the Formulus UI workflow on a disposable GitHub runner.');
}
const folder = 'ui-evidence';
mkdirSync(folder);
const adb = (...args) => execFileSync('adb', ['-s', 'emulator-5554', ...args], {
  timeout: 15000, maxBuffer: 12 * 1024 * 1024,
});
const shell = (...args) => adb('shell', ...args);
const tap = ({ x, y }) => shell('input', 'tap', String(x), String(y));

async function waitFor(description, find) {
  console.log('Looking for ' + description);
  const until = Date.now() + 90000;
  let lastField;
  while (Date.now() < until) {
    await pause(750);
    const path = '/sdcard/ode-screen.xml';
    const result = shell('uiautomator', 'dump', path).toString();
    if (!result.includes(path)) continue;
    const nodes = readScreen(adb('exec-out', 'cat', path).toString());
    lastField = visitField(nodes);
    const found = find(nodes);
    if (found) return found;
  }
  const observed = lastField
    ? `; last visit field: ${JSON.stringify(lastField.text)}, focused: ${lastField.focused}`
    : '; no unambiguous visit field in last dump';
  throw new Error('Timed out waiting for ' + description + observed);
}

async function screenshot(name) {
  await pause(400);
  const bytes = adb('exec-out', 'screencap', '-p');
  if (bytes.length < 1024 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error('Invalid screenshot');
  }
  writeFileSync(folder + '/' + name + '.png', bytes);
}

async function openForm() {
  shell('am', 'start', '-W', '-n', app + '/.MainActivity');
  const button = await waitFor('welcome screen or field form', nodes =>
    labelled(nodes, /^Get started$/i) || labelled(nodes, /^Open field form$/));
  if (button.labels.some(label => /^Get started$/i.test(label))) {
    tap(button);
    tap(await waitFor('Home tab', nodes => labelled(nodes, /^Home\b/i)));
    tap(await waitFor('injected Formulus bridge', nodes => labelled(nodes, /^Open field form$/)));
  } else {
    tap(button);
  }
}

try {
  await openForm();
  const field = await waitFor('Visit code in Formplayer', nodes => visitField(nodes));
  await screenshot('01-form');
  tap(field);
  await enterVisitCode('ODE150', waitFor, character => shell('input', 'text', character));
  await screenshot('02-entered');
  // Allow the trailing draft write to finish before killing the native process.
  await pause(5000);
  shell('am', 'force-stop', app);
  await openForm();
  const resume = await waitFor('draft chooser', nodes =>
    labelled(nodes, /Resume Draft or Start New/i) && labelled(nodes, /^Resume$/i));
  await screenshot('03-draft');
  tap(resume);
  await waitFor('resumed visit code', nodes => visitField(nodes, 'ODE150'));
  await screenshot('04-resumed');
  console.log('Formulus restored the draft after process restart.');
} catch (error) {
  await screenshot('failure').catch(() => console.error('Could not capture the failure screen.'));
  throw error;
}

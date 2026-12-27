// Rehearse the same scripts as prepare-next-formulus-build-code.yml in a scratch tree.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

const android = 'android/app/build.gradle';
const ios = 'ios/Formulus.xcodeproj/project.pbxproj';
const maximum = 2_100_000_000;

export function code(value) {
  if (!/^(0|[1-9][0-9]*)$/.test(value) || Number(value) > maximum) {
    throw new Error('Expected a non-negative integer build code');
  }
  return Number(value);
}

export function base(gradle, project) {
  const values = [...gradle.matchAll(/^\s*versionCode\s*=\s*(\d+)\s*$/gm),
    ...project.matchAll(/^\s*CURRENT_PROJECT_VERSION = (\d+);\s*$/gm)];
  const number = code(values[0]?.[1]);
  if (values.length !== 3 || !number || number % 4 || number + 3 > maximum ||
      values.some(match => code(match[1]) !== number) ||
      [...project.matchAll(/CURRENT_PROJECT_VERSION\s*=/g)].length !== 2) {
    throw new Error('Expected one aligned Android base and two matching iOS build numbers');
  }
  return number;
}

export function nextBlock(reservations, published) {
  const abovePublished = 4 * (1 + Math.floor(Math.max(...published.map(code)) / 4));
  const candidate = Math.max(...reservations, abovePublished);
  if (candidate + 3 > maximum) throw new Error('No valid four-code block remains');
  return candidate;
}

function inspect(branch, remote) {
  const ref = 'refs/remotes/' + remote + '/' + branch;
  const sha = execFileSync('git', ['rev-parse', '--verify', ref], { encoding: 'utf8' }).trim();
  const read = path => execFileSync('git', ['show', sha + ':formulus/' + path], { encoding: 'utf8' });
  const current = base(read(android), read(ios));
  const dir = mkdtempSync(join(tmpdir(), 'ode-native-'));
  try {
    for (const file of [android, ios, 'package.json', 'scripts/bumpNativeBuildCode.js',
      'scripts/validateNativeVersions.js']) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), read(file));
    }
    console.log(branch, sha, 'source base', current);
    for (const script of ['validateNativeVersions', 'bumpNativeBuildCode', 'validateNativeVersions']) {
      execFileSync(process.execPath, ['scripts/' + script + '.js'], { cwd: dir, stdio: 'inherit' });
    }
    return current;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const options = Object.fromEntries(['play', 'apple', 'fdroid', 'github', 'remote'].map(k => [k, { type: 'string' }]));
  const { values } = parseArgs({ options });
  const remote = values.remote ?? 'upstream';
  if (!['upstream', 'origin'].includes(remote)) throw new Error('Choose upstream or origin');
  const reservations = ['main', 'dev'].map(branch => inspect(branch, remote));
  const channels = ['play', 'apple', 'fdroid', 'github'];
  const missing = channels.filter(channel => values[channel] === undefined);
  if (missing.length) {
    console.log('Preview only. Missing publisher checks:', missing.join(', '));
  } else {
    const n = nextBlock(reservations, channels.map(channel => values[channel]));
    console.log('Candidate for publisher review only:', n, 'through', n + 3);
  }
}

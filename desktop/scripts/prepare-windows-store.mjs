// Stage the Store version in each disposable Windows checkout before building
// the executables or checking their versions against the MSIX manifests.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { releaseVersion, versionKey } from './submit-windows-store.mjs';

export function prepareWindowsStore(root, event, ref) {
  const read = name => readFileSync(join(root, name), 'utf8');
  const source = JSON.parse(read('package.json')).version;
  const sourcePackage = releaseVersion('v' + source);
  let version = source;

  // PRs exercise the dev path. Tagged releases always use the checked-in
  // version, even when the Store is testing a later patch.
  if (
    event === 'pull_request' ||
    (event === 'workflow_dispatch' && ref === 'refs/heads/dev')
  ) {
    const requested = read('windows-store-version.txt').trim();
    const candidate = releaseVersion('v' + requested);
    if (versionKey(candidate) > versionKey(sourcePackage)) version = requested;
  }

  // Check every original value before writing. Cargo.lock can have many
  // dependencies with the same version as the desktop crate.
  const edits = [
    ['package.json', '  "version": "'],
    ['src-tauri/tauri.conf.json', '  "version": "'],
    ['src-tauri/Cargo.toml', '[package]\nname = "odedesktop"\nversion = "'],
    ['src-tauri/Cargo.lock', '[[package]]\nname = "odedesktop"\nversion = "'],
    ['src/lib/synkConstants.ts', "export const SYNKRONUS_CLIENT_VERSION = '"],
  ].map(([name, prefix]) => {
    const content = read(name);
    const start = content.includes('\r\n')
      ? prefix.replaceAll('\n', '\r\n')
      : prefix;
    const quote = prefix.at(-1);
    const parts = content.split(start + source + quote);
    if (parts.length !== 2) {
      throw new Error('Desktop version mismatch in ' + name);
    }
    return [name, parts.join(start + version + quote)];
  });
  if (version !== source) {
    for (const [name, content] of edits)
      writeFileSync(join(root, name), content);
  }
  return { source, version, packageVersion: releaseVersion('v' + version) };
}

if (import.meta.main) {
  const { GITHUB_EVENT_NAME, GITHUB_REF, GITHUB_STEP_SUMMARY } = process.env;
  const result = prepareWindowsStore(
    join(import.meta.dirname, '..'),
    GITHUB_EVENT_NAME,
    GITHUB_REF,
  );
  const note = `Desktop source ${result.source} → Windows Store ${result.packageVersion}`;
  console.log(note);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, note + '\n');
}

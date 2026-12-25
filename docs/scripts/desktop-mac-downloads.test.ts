import assert from 'node:assert/strict';
import {test} from 'node:test';

import {desktopMacDownloads, notarizedMacDownload} from '../src/desktopMacDownloads';

function asset(name: string) {
  return {name, browser_download_url: `https://example.org/releases/${name}`};
}

const universal = asset('ode-desktop-darwin-universal-1.4.0.dmg');
const arm = asset('ode-desktop-darwin-arm64-ODE.Desktop_aarch64.dmg');
const intel = asset('ode-desktop-darwin-amd64-ODE.Desktop.app.zip');

test('one universal installer replaces both older Mac downloads', () => {
  const rows = desktopMacDownloads([intel, arm, asset(universal.name + '.sha256'), universal]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].architecture, 'universal');
  assert.equal(rows[0].asset, universal);
});

test('older releases still offer architecture-specific DMG and ZIP files', () => {
  const rows = desktopMacDownloads([intel, arm]);
  assert.deepEqual(rows.map(row => row.asset), [arm, intel]);
});

test('checksums and other products are never offered as installers', () => {
  const rows = desktopMacDownloads([
    asset(universal.name + '.sha256'),
    asset('synkronus-cli-darwin-arm64-1.4.0.zip'),
  ]);
  assert.ok(rows.every(row => !row.asset));
});

test('trusted Mac button requires the exact notarized installer on a stable release', () => {
  const tag_name = 'v1.5.0';
  const name = 'ode-desktop-darwin-universal-1.5.0-notarized.dmg';
  const verified = {
    name,
    browser_download_url: `https://github.com/OpenDataEnsemble/ode/releases/download/${tag_name}/${name}`,
  };
  assert.equal(notarizedMacDownload({tag_name, assets: [universal, verified]}), verified);
  assert.equal(notarizedMacDownload({tag_name, assets: [universal]}), undefined);
  assert.equal(notarizedMacDownload({tag_name, assets: [asset(name)]}), undefined);
  assert.equal(notarizedMacDownload({tag_name: 'v1.5.1', assets: [verified]}), undefined);
  assert.equal(notarizedMacDownload({tag_name, assets: [verified], prerelease: true}), undefined);
  assert.equal(notarizedMacDownload({tag_name, assets: [verified], draft: true}), undefined);
  assert.equal(notarizedMacDownload(null), undefined);
  assert.ok(desktopMacDownloads([verified]).every(row => !row.asset));
});

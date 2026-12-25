import test from 'node:test';
import assert from 'node:assert/strict';
import { base, nextBlock } from './check-formulus-codes.mjs';

test('a reservation can be used only above every published or committed code', () => {
  assert.equal(nextBlock([108, 112], [108, 108, 111, 108]), 112);
  for (let channel = 0; channel < 4; channel++) {
    const high = [108, 108, 111, 108];
    high[channel] = 112;
    assert.equal(nextBlock([108, 112], high), 116);
  }
  assert.equal(nextBlock([116, 112], [112, 109, 115, 108]), 116);
  for (const bad of ['-1', '1.2', '', '112rc', '2099999999']) {
    assert.throws(() => nextBlock([112], [bad]));
  }
});

test('both iOS configurations must match Android', () => {
  const ios = 'CURRENT_PROJECT_VERSION = 108;\n';
  assert.equal(base('versionCode = 108', ios + ios), 108);
  for (const project of [ios, ios.repeat(3), ios + 'CURRENT_PROJECT_VERSION = 112;']) {
    assert.throws(() => base('versionCode = 108', project));
  }
  assert.throws(() => base('versionCode = 109', ios + ios));
});

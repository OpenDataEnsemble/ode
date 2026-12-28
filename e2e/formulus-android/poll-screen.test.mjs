import assert from 'node:assert/strict';
import test from 'node:test';
import { pollScreen } from './poll-screen.mjs';
import { app, labelled } from './screen.mjs';

const complete = 'UI hierchary dumped to: /sdcard/ode-screen.xml';
const nullRoot = 'ERROR: null root node returned by UiTestAutomationBridge.';
const interrupted = Object.assign(new Error('uiautomator exited with status 137'), {
  status: 137,
  stdout: Buffer.from(complete),
});
const xml = label => `<node package="${app}" enabled="true" class="android.view.View" text="${label}" bounds="[0,0][20,20]"/>`;

function fixture(outcomes) {
  let time = 0;
  let file = xml('Ready');
  const calls = [];
  const adb = (...args) => {
    if (args[1] === 'rm') {
      calls.push('clear');
      file = undefined;
      return '';
    }
    if (args[1] === 'uiautomator') {
      calls.push('dump');
      const outcome = outcomes.shift();
      assert.ok(outcome, 'Unexpected dump after the polling deadline');
      if (outcome.xml) file = outcome.xml;
      if (outcome.error) throw outcome.error;
      return outcome.output;
    }
    if (args[1] === 'cat') {
      calls.push('read');
      assert.ok(file, 'No XML written by this attempt');
      return file;
    }
    assert.fail('Unexpected ADB command');
  };
  return {
    calls,
    poll: () => pollScreen('ready screen', nodes => labelled(nodes, /^Ready$/), adb, {
      now: () => time,
      sleep: async ms => { time += ms; },
    }),
  };
}

test('retries a null-root dump before accepting fresh XML', async () => {
  const { poll, calls } = fixture([
    { output: nullRoot },
    { output: complete, xml: xml('Ready') },
  ]);
  assert.ok(await poll());
  assert.deepEqual(calls, ['clear', 'dump', 'clear', 'dump', 'read']);
});

test('discards XML from an interrupted dump even if stdout reports completion', async () => {
  const { poll, calls } = fixture([
    { error: interrupted, xml: xml('Ready') },
    { output: complete, xml: xml('Other screen') },
    { output: complete, xml: xml('Ready') },
  ]);
  assert.ok(await poll());
  assert.deepEqual(calls, ['clear', 'dump', 'clear', 'dump', 'read', 'clear', 'dump', 'read']);
});

test('persistent dump failures time out and retain the last error', async () => {
  const { poll, calls } = fixture(Array.from({ length: 119 }, () => ({ error: interrupted })));
  await assert.rejects(poll(), error => {
    assert.match(error.message, /^Timed out waiting for ready screen/);
    assert.equal(error.cause, interrupted);
    return true;
  });
  assert.equal(calls.filter(call => call === 'dump').length, 119);
  assert.equal(calls.includes('read'), false);
});

test('does not accept stale XML if the command reports success without writing a file', async () => {
  const { poll, calls } = fixture([{ output: complete }]);
  await assert.rejects(poll(), /No XML written by this attempt/);
  assert.deepEqual(calls, ['clear', 'dump', 'read']);
});

test('unrelated ADB errors fail immediately', async () => {
  const error = Object.assign(new Error('device offline'), { status: 1 });
  const { poll, calls } = fixture([{ error }]);
  await assert.rejects(poll(), actual => actual === error);
  assert.deepEqual(calls, ['clear', 'dump']);
});

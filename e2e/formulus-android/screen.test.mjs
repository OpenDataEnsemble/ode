import assert from 'node:assert/strict';
import test from 'node:test';
import { app, enterVisitCode, readScreen, labelled, visitField } from './screen.mjs';

function node(type, text, extra = '', pkg = app) {
  return '<node package="' + pkg + '" class="' + type + '" enabled="true" ' +
    'text="' + text + '" bounds="[10,20][110,80]" ' + extra + '/>';
}
const view = node('android.webkit.WebView', '');
const label = node('android.view.View', 'Visit code *');
const field = node('android.widget.EditText', 'ODE150');

test('finds an accessible control in the app and ignores the keyboard', () => {
  const xml = node('Button', 'Home', '', 'keyboard') + node('Button', '', 'content-desc="Home"');
  const nodes = readScreen(xml);
  assert.equal(nodes.length, 1);
  const home = labelled(nodes, /^Home$/);
  assert.deepEqual([home.x, home.y], [60, 50]);
  assert.equal(readScreen(xml.replaceAll('enabled="true"', 'enabled="false"')).length, 0);
});

test('requires the value in the embedded form field after restart', () => {
  assert.ok(visitField(readScreen(view + label + field), 'ODE150'));
  for (const xml of [label + field, view + field, view + label + node('Text', 'ODE150'),
    view + label + node('android.widget.EditText', 'old')]) {
    assert.equal(visitField(readScreen(xml), 'ODE150'), undefined);
  }
});


test('requires an unambiguous visit input and matches its value, not its description', () => {
  const wrongValue = node('android.widget.EditText', 'OD10', 'content-desc="ODE150"');
  assert.equal(visitField(readScreen(view + label + wrongValue), 'ODE150'), undefined);
  assert.equal(visitField(readScreen(view + label + field + wrongValue)), undefined);
  assert.equal(visitField(readScreen(view + label + field), 'ODE150', { focused: true }), undefined);
});

test('waits for focus and each exact prefix before sending the next character', async () => {
  let value = '';
  let previous = '';
  let acknowledged = '';
  const keys = [];
  const screen = (text, focused) => readScreen(
    view + label + node('android.widget.EditText', text, `focused="${focused}"`),
  );

  await enterVisitCode('ODE150', async (description, find) => {
    if (value === '') {
      assert.equal(find(screen('', false)), undefined);
    } else {
      assert.equal(find(screen(previous, true)), undefined);
    }
    assert.ok(find(screen(value, true)), description);
    acknowledged = value;
  }, character => {
    assert.equal(acknowledged, value);
    keys.push(character);
    previous = value;
    value += character;
  });

  assert.deepEqual(keys, [...'ODE150']);
  assert.equal(acknowledged, 'ODE150');
});

test('stops on a missing character without accepting or typing the remaining code', async () => {
  let value = '';
  const keys = [];
  await assert.rejects(enterVisitCode('ODE150', async (description, find) => {
    const nodes = readScreen(
      view + label + node('android.widget.EditText', value, 'focused="true"'),
    );
    if (!find(nodes)) throw new Error(description + ': saw ' + value);
  }, character => {
    keys.push(character);
    if (character !== 'E') value += character;
  }), /typed visit code ODE: saw OD/);
  assert.deepEqual(keys, ['O', 'D', 'E']);
});

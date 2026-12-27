import assert from 'node:assert/strict';
import test from 'node:test';
import { app, readScreen, labelled, visitField } from './screen.mjs';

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

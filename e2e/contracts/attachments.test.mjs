import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import test from 'node:test';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('a lost upload response and retry leave one downloadable original', async () => {
  const password = process.env.ODE_E2E_PASSWORD;
  assert.ok(password, 'Set ODE_E2E_PASSWORD for the isolated test server');
  const headers = { 'x-ode-version': '1.5.0' };
  async function request(method, path, body, status = 200) {
    const response = await fetch('http://127.0.0.1:18080/api' + path, {
      method, body, headers, redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.status, status, method + ' ' + path);
    return response;
  }
  async function post(path, data) {
    const json = new Blob([JSON.stringify(data)], { type: 'application/json' });
    return (await request('POST', path, json)).json();
  }

  const { token } = await post('/auth/login', { username: 'ode_e2e', password });
  assert.ok(token, 'Login did not return a token');
  headers.Authorization = 'Bearer ' + token;

  const id = randomUUID() + '.bin';
  const path = '/attachments/' + id;
  const original = Buffer.from([0, 1, 2, 127, 128, 255, 10, 13]);
  const now = new Date().toISOString();
  const record = {
    observation_id: randomUUID(), form_type: 'attachment_test', form_version: '1.0.0',
    created_at: now, updated_at: now, deleted: false, data: { file: id },
  };
  const push = await post('/sync/push', {
    client_id: 'sender', transmission_id: randomUUID(), records: [record],
  });
  assert.equal(push.success_count, 1);
  await request('HEAD', path, undefined, 404);

  async function upload(bytes, status) {
    const form = new FormData();
    form.set('file', new Blob([bytes]), id);
    const response = await request('PUT', path, form, status);
    await response.body.cancel();
  }
  // Discard the acknowledgement, then repeat the request. A conflicting
  // payload must not replace the file committed by the first request.
  await upload(original, 200);
  await upload(original, 409);
  await upload(Buffer.from('different content'), 409);
  await request('HEAD', path + '?original=true');

  const reader = { client_id: 'second-device' };
  const { records } = await post('/sync/pull', reader);
  assert.deepEqual(records.map(r => r.observation_id), [record.observation_id]);
  assert.equal(records[0].data.file, id);
  const { operations } = await post('/attachments/manifest', { ...reader, since_version: 0 });
  assert.equal(operations.length, 1);
  assert.equal(operations[0].operation, 'download');
  assert.equal(operations[0].attachment_id, id);
  assert.equal(operations[0].size, original.length);
  const file = await request('GET', path + '?original=true');
  const bytes = Buffer.from(await file.arrayBuffer());
  assert.equal(bytes.length, original.length);
  assert.equal(digest(bytes), digest(original));
});

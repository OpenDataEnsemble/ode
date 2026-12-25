/**
 * @jest-environment node
 *
 * Run explicitly against a disposable Synkronus instance. Keep this outside
 * the normal unit test patterns so a normal Jest run never contacts a server.
 */
import { jest, expect, test } from '@jest/globals';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';

let mockRoot;
jest.mock('react-native-fs', () => {
  const files = jest.requireActual('node:fs/promises');
  return {
    mkdir: path => files.mkdir(path, { recursive: true }),
    exists: path =>
      files.access(path).then(
        () => true,
        error => {
          if (error.code === 'ENOENT') return false;
          throw error;
        },
      ),
    readDir: path => files.readdir(path, { withFileTypes: true }),
    copyFile: files.copyFile,
    stat: files.stat,
    unlink: files.unlink,
  };
});
jest.mock('../src/profiles/ProfilePaths', () => ({
  profilePaths: { attachments: () => mockRoot + '/attachments' },
}));
jest.mock('../src/profiles/ProfileActivity', () => ({
  profileActivity: jest
    .requireActual('../src/services/testUtils/profileMocks')
    .createProfileActivityMock(),
}));
jest.mock('../src/profiles/ProfileStorage', () => ({
  getItem: async () => null,
}));
jest.mock('../src/profiles/ProfileRuntime', () => ({}));
jest.mock('../src/services/ServerConfigService', () => ({}));
jest.mock('../src/services/ClientIdService', () => ({}));
jest.mock('../src/services/NetworkProfileService', () => ({}));
jest.mock('../src/api/synkronus/Auth', () => ({}));
jest.mock('../src/api/synkronus/generated', () => ({}));
jest.mock('../src/database/database', () => ({}));
jest.mock('../src/database/DatabaseService', () => ({}));
jest.mock('../src/mappers/ObservationMapper', () => ({}));
jest.mock('../src/diagnostics/logger', () => ({ logger: { info: jest.fn() } }));
jest.mock('../src/i18n/instance', () => ({ i18n: { t: key => key } }));
jest.mock('react-native-zip-archive', () => ({}));

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const endpoint = 'http://127.0.0.1:18080/api';

test('a restart after PUT drains the pending queue without overwriting the original', async () => {
  const password = process.env.ODE_E2E_PASSWORD;
  if (!password) throw new Error('Set ODE_E2E_PASSWORD for the test server');
  const headers = { 'x-ode-version': '1.5.0' };
  async function request(path, options = {}) {
    return fetch(endpoint + path, {
      ...options,
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
  }
  async function post(path, body) {
    const response = await request(path, {
      method: 'POST',
      body: new Blob([JSON.stringify(body)], { type: 'application/json' }),
    });
    expect(response.status).toBe(200);
    return response.json();
  }
  const { token } = await post('/auth/login', {
    username: 'ode_e2e',
    password,
  });
  if (!token) throw new Error('No session for the test user');
  headers.Authorization = 'Bearer ' + token;
  const base = await fs.mkdtemp(join(tmpdir(), 'ode-upload-'));
  const id = randomUUID() + '.pdf';
  const other = randomUUID() + '.pdf';
  const bytes = Buffer.from('%PDF-1.4\n% synthetic upload fixture\n%%EOF');
  const original = hash(bytes);
  const path = '/attachments/' + id;
  let puts = 0;
  const transport = {
    async checkAttachmentExists({ attachmentId }) {
      expect(attachmentId).toBe(id);
      const { status } = await request(path, { method: 'HEAD' });
      expect([200, 404]).toContain(status);
      return { status };
    },
    async uploadAttachment({ attachmentId, file }) {
      expect(attachmentId).toBe(id);
      const body = new FormData();
      const pending = await fs.readFile(file.uri.slice('file://'.length));
      body.set('file', new Blob([pending], { type: file.type }), file.name);
      const response = await request(path, { method: 'PUT', body });
      expect(response.status).toBe(200);
      await response.body.cancel();
      puts++;
      // Simulate process loss before the native client can clear pending/.
      throw new Error('interrupted after server commit');
    },
  };
  async function syncOnce() {
    jest.resetModules();
    const { synkronusApi } = jest.requireActual('../src/api/synkronus');
    jest.spyOn(synkronusApi, 'getApi').mockResolvedValue(transport);
    const ids = await synkronusApi.getAttachmentsUploadManifest();
    return synkronusApi.uploadAttachments(ids);
  }
  try {
    const { commitDraftAttachmentsAfterSave } = jest.requireActual(
      '../src/services/attachmentStorage',
    );
    for (const [profile, file] of [
      ['b', other],
      ['a', id],
    ]) {
      mockRoot = join(base, profile);
      const draft = join(mockRoot, 'attachments', 'draft');
      await fs.mkdir(draft, { recursive: true });
      await fs.writeFile(join(draft, file), bytes);
      await commitDraftAttachmentsAfterSave({ file });
    }
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const first = await syncOnce();
    error.mockRestore();
    expect(first).toMatchObject([
      {
        success: false,
        message: expect.stringContaining('interrupted after server commit'),
      },
    ]);
    const queue = join(mockRoot, 'attachments', 'pending');
    expect(await fs.readdir(queue)).toEqual([id]);
    expect(hash(await fs.readFile(join(queue, id)))).toBe(original);
    expect(await syncOnce()).toMatchObject([
      { success: true, bytesWritten: bytes.length },
    ]);
    expect(await fs.readdir(queue)).toEqual([]);
    expect(await syncOnce()).toEqual([]);
    expect(puts).toBe(1);
    expect(
      hash(await fs.readFile(join(mockRoot, 'attachments', 'synced', id))),
    ).toBe(original);
    expect(await fs.readdir(join(base, 'b', 'attachments', 'pending'))).toEqual(
      [other],
    );
    const response = await request(path + '?original=true');
    expect(response.status).toBe(200);
    expect(hash(Buffer.from(await response.arrayBuffer()))).toBe(original);
    const manifest = await post('/attachments/manifest', {
      client_id: 'queue-reader',
      since_version: 0,
    });
    const ids = manifest.operations.map(op => op.attachment_id);
    expect(ids.filter(value => value === id)).toHaveLength(1);
    expect(ids).not.toContain(other);
  } finally {
    jest.restoreAllMocks();
    await fs.rm(base, { recursive: true, force: true });
  }
});

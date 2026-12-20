/// <reference types="jest" />

jest.mock('../../../diagnostics/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    breadcrumb: jest.fn(async () => {}),
  },
}));
jest.mock(
  '../../../profiles/ProfileRuntime',
  () => ({ getActiveProfile: () => ({ serverUrl: 'https://example.test' }) }),
  { virtual: true },
);

jest.mock(
  '../../../profiles/ProfileActivity',
  () => ({
    profileActivity:
      require('../../../services/testUtils/profileMocks').createProfileActivityMock(),
  }),
  { virtual: true },
);
jest.mock(
  '../../../profiles/ProfilePaths',
  () =>
    require('../../../services/testUtils/profileMocks').createProfilePathsMock(
      '/profiles/test',
    ),
  { virtual: true },
);
jest.mock('../../../services/ServerConfigService', () => ({
  serverConfigService: { getServerUrl: async () => 'https://example.test' },
}));
jest.mock('../Auth', () => ({
  getApiAuthToken: jest.fn(),
  isForbiddenError: jest.fn(),
}));

jest.mock('../../../profiles/ProfileStorage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));

jest.mock('react-native-fs', () => ({
  __esModule: true,
  default: {
    mkdir: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('react-native-zip-archive', () => ({
  unzip: jest.fn(),
}));

import { jest, describe, test, expect, beforeEach } from '@jest/globals';

jest.mock('../../../database/DatabaseService', () => ({
  databaseService: { getLocalRepo: jest.fn() },
}));

jest.mock('../../../database/database', () => ({
  database: {},
}));

jest.mock('../../../services/ClientIdService', () => ({
  clientIdService: {
    getClientId: jest.fn(),
  },
}));

jest.mock('../generated', () => ({
  Configuration: jest.fn().mockImplementation(function Configuration(cfg) {
    Object.assign(this, cfg);
  }),
  DefaultApi: jest.fn(),
}));

import AsyncStorage from '../../../profiles/ProfileStorage';
import { synkronusApi } from '..';
import { clientIdService } from '../../../services/ClientIdService';
import { databaseService } from '../../../database/DatabaseService';
import { networkProfileService } from '../../../services/NetworkProfileService';
import { deferred } from '../../../services/testUtils/profileMocks';

describe('attachment manifest resume behavior', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    jest.clearAllMocks();
    storage.clear();
    storage.set(
      '@settings',
      JSON.stringify({ serverUrl: 'https://example.test' }),
    );
    storage.set('@last_attachment_version', '4');
    storage.set('@repository_generation', '7');

    (AsyncStorage.getItem as jest.Mock).mockImplementation(async key =>
      storage.has(key) ? storage.get(key) : null,
    );
    (AsyncStorage.setItem as jest.Mock).mockImplementation(
      async (key, value) => {
        storage.set(key, value);
      },
    );
    (AsyncStorage.removeItem as jest.Mock).mockImplementation(async key => {
      storage.delete(key);
    });
    jest.spyOn(clientIdService, 'getClientId').mockResolvedValue('client-1');
    jest.spyOn(synkronusApi, 'clearTokenCache').mockImplementation(() => {});
  });

  test('keeps sync active while prefetch drains after a failed database apply', async () => {
    const { profileActivity } = require('../../../profiles/ProfileActivity');
    const nextPage = deferred<never>();
    const prefetchStarted = deferred<void>();
    const applyFailed = deferred<void>();
    jest.spyOn(networkProfileService, 'getSyncKnobs').mockResolvedValueOnce({
      pullPageSize: 250,
      pushBatchSize: 4,
      attachmentConcurrency: 1,
    });
    jest
      .spyOn(networkProfileService, 'recordPullPageDuration')
      .mockResolvedValue(250);
    const api = {
      syncPull: jest
        .fn()
        .mockResolvedValueOnce({
          data: {
            records: [],
            repository_generation: 7,
            current_version: 2,
            change_cutoff: 1,
            has_more: true,
          },
        })
        .mockImplementationOnce(() => {
          prefetchStarted.resolve();
          return nextPage.promise;
        }),
    };
    jest.spyOn(synkronusApi, 'getApi').mockResolvedValue(api as never);
    (databaseService.getLocalRepo as jest.Mock).mockReturnValue({
      applyServerChanges: jest.fn(async () => {
        await prefetchStarted.promise;
        applyFailed.resolve();
        throw new Error('apply failed');
      }),
    });
    let settled = false;
    const sync = synkronusApi.syncObservations().catch(error => {
      settled = true;
      return error;
    });
    await applyFailed.promise;
    expect(settled).toBe(false);
    expect(profileActivity.isBusy()).toBe(true);
    expect(() => profileActivity.block()).toThrow('Wait for profile jobs');
    nextPage.reject(new Error('prefetch failed'));
    expect(await sync).toEqual(new Error('apply failed'));
    expect(profileActivity.isBusy()).toBe(false);
    expect(storage.get('@last_seen_version')).toBeUndefined();
  });

  test('location repair pages from zero without pushing or moving sync cursors', async () => {
    storage.set('@last_seen_version', '32');
    const record = {
      observation_id: 'repair',
      form_type: 'visit',
      form_version: '1',
      geolocation: { latitude: 1, longitude: 2 },
      created_at: '2025-02-01T00:00:00Z',
      updated_at: '2025-02-01T00:01:00Z',
      data: {},
    };
    const api = {
      syncPull: jest
        .fn()
        .mockResolvedValueOnce({
          data: {
            records: [record],
            repository_generation: 7,
            current_version: 45,
            change_cutoff: 16,
            has_more: true,
          },
        })
        .mockResolvedValueOnce({
          data: {
            records: [],
            repository_generation: 7,
            current_version: 45,
            has_more: false,
          },
        }),
      syncPush: jest.fn(),
    };
    jest.spyOn(synkronusApi, 'getApi').mockResolvedValue(api as never);
    jest.spyOn(networkProfileService, 'getSyncKnobs').mockResolvedValue({
      pullPageSize: 8,
      pushBatchSize: 4,
      attachmentConcurrency: 1,
    });
    jest
      .spyOn(networkProfileService, 'recordPullPageDuration')
      .mockResolvedValue(8);
    const repo = {
      restoreMissingLocations: jest
        .fn()
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(0),
      applyServerChanges: jest.fn(),
    };
    (databaseService.getLocalRepo as jest.Mock).mockReturnValue(repo);
    const onChecked = jest.fn();
    expect(await synkronusApi.restoreObservationLocations({ onChecked })).toBe(
      1,
    );
    expect(onChecked).toHaveBeenLastCalledWith(1);
    expect(api.syncPull).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        syncPullRequest: expect.objectContaining({ since: { version: 0 } }),
      }),
    );
    expect(api.syncPull).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        syncPullRequest: expect.objectContaining({ since: { version: 16 } }),
      }),
    );
    expect(repo.restoreMissingLocations).toHaveBeenCalledWith([
      expect.objectContaining({
        observationId: 'repair',
        geolocation: record.geolocation,
      }),
    ]);
    expect(api.syncPush).not.toHaveBeenCalled();
    expect(repo.applyServerChanges).not.toHaveBeenCalled();
    expect(storage.get('@last_seen_version')).toBe('32');
    expect(storage.get('@last_attachment_version')).toBe('4');
  });

  test('cancelling after a repair page stops the scan without touching sync state', async () => {
    storage.set('@last_seen_version', '32');
    const controller = new AbortController();
    const syncPull = jest.fn().mockResolvedValue({
      data: {
        repository_generation: 7,
        current_version: 45,
        change_cutoff: 16,
        has_more: true,
        records: [{ observation_id: 'visit-1', data: {} }],
      },
    });
    jest.spyOn(synkronusApi, 'getApi').mockResolvedValue({ syncPull } as never);
    jest.spyOn(networkProfileService, 'getSyncKnobs').mockResolvedValue({
      pullPageSize: 8,
      pushBatchSize: 4,
      attachmentConcurrency: 1,
    });
    jest
      .spyOn(networkProfileService, 'recordPullPageDuration')
      .mockResolvedValue(8);
    const repo = { restoreMissingLocations: jest.fn().mockResolvedValue(1) };
    (databaseService.getLocalRepo as jest.Mock).mockReturnValue(repo);
    await expect(
      synkronusApi.restoreObservationLocations({
        signal: controller.signal,
        isCancelled: () => controller.signal.aborted,
        onChecked: () => controller.abort(),
      }),
    ).rejects.toThrow(/cancel/i);
    expect(syncPull).toHaveBeenCalledTimes(1);
    expect(syncPull.mock.calls[0][1].signal).toBe(controller.signal);
    expect(repo.restoreMissingLocations).toHaveBeenCalledTimes(1);
    expect(storage.get('@last_seen_version')).toBe('32');
    expect(storage.get('@last_attachment_version')).toBe('4');
  });

  test('advances attachment cursor and defers failed downloads for future syncs', async () => {
    const api = {
      getAttachmentManifest: jest.fn().mockResolvedValue({
        data: {
          current_version: 8,
          repository_generation: 7,
          operations: [
            { operation: 'download', attachment_id: 'a-1' },
            { operation: 'download', attachment_id: 'a-2' },
          ],
        },
      }),
    };
    jest.spyOn(synkronusApi, 'getApi').mockResolvedValue(api as never);
    jest.spyOn(synkronusApi, 'getConfig').mockResolvedValue({
      basePath: 'https://example.test',
    } as never);
    const privateApi = synkronusApi as unknown as {
      downloadRawFiles: (...args: unknown[]) => Promise<unknown>;
      processAttachmentManifest: () => Promise<number>;
    };
    jest
      .spyOn(privateApi, 'downloadRawFiles')
      .mockResolvedValueOnce([
        {
          success: false,
          message: 'network error',
          filePath: '/tmp/a-1',
          bytesWritten: 0,
        },
        {
          success: true,
          message: 'ok',
          filePath: '/tmp/a-2',
          bytesWritten: 5,
        },
      ])
      .mockResolvedValueOnce([
        {
          success: true,
          message: 'ok',
          filePath: '/tmp/a-1',
          bytesWritten: 9,
        },
      ]);

    const firstPending = await privateApi.processAttachmentManifest();
    expect(firstPending).toBe(1);
    expect(storage.get('@last_attachment_version')).toBe('8');
    expect(storage.get('@deferred_attachment_downloads')).toBe(
      JSON.stringify([{ attachmentId: 'a-1', repositoryGeneration: 7 }]),
    );

    api.getAttachmentManifest.mockResolvedValueOnce({
      data: {
        current_version: 8,
        repository_generation: 7,
        operations: [],
      },
    });

    const secondPending = await privateApi.processAttachmentManifest();
    expect(secondPending).toBe(0);
    expect(storage.get('@deferred_attachment_downloads')).toBeUndefined();

    const downloadRawFiles = privateApi.downloadRawFiles as jest.Mock;
    expect(downloadRawFiles).toHaveBeenNthCalledWith(
      2,
      ['https://example.test/api/attachments/a-1'],
      expect.any(Array),
      undefined,
      expect.objectContaining({ overwrite: false, concurrency: 1 }),
    );
  });
});

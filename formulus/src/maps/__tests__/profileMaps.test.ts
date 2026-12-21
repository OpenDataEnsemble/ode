import RNFS from 'react-native-fs';
import { OfflineManager } from '@maplibre/maplibre-react-native';
import { checkBasemapOnline, loadBasemap } from '../BasemapService';
import {
  deleteOfflineArea,
  downloadOfflineArea,
  listOfflineAreas,
  removeProfileMaps,
  resumeOfflineArea,
} from '../OfflineMapsService';
import { buildRasterStyle, resolveBasemap } from '../basemap';

let mockProfile = 'A';
const mockUrl = 'https://study.example/raster.json';
jest.mock('../../profiles/ProfileRuntime', () => ({
  getActiveProfile: () => ({ id: mockProfile }),
}));
jest.mock('../../profiles/ProfilePaths', () => ({
  profileCacheRootFor: (id: string) => '/cache/' + id,
  profileRootFor: (id: string) => '/docs/' + id,
}));
jest.mock('../../services/AppConfigService', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      loadConfig: async () => {},
      getConfig: () => ({
        maps: { styleUrl: mockUrl, allowOfflineDownload: true },
      }),
    }),
  },
}));
jest.mock('../../diagnostics/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn() },
}));
jest.mock('react-native-fs', () => ({
  exists: jest.fn(),
  writeFile: jest.fn(),
  readFile: jest.fn(),
  mkdir: jest.fn(),
  readDir: jest.fn(async () => []),
}));
jest.mock(
  '@maplibre/maplibre-react-native',
  () => ({
    OfflineManager: {
      getPacks: jest.fn(),
      getPack: jest.fn(),
      deletePack: jest.fn(),
      removeListener: jest.fn(),
      setTileCountLimit: jest.fn(),
      setProgressEventThrottle: jest.fn(),
      createPack: jest.fn(),
    },
  }),
  { virtual: true },
);

const style = buildRasterStyle(
  { tiles: ['https://study.example/{z}/{x}/{y}.png'] },
  [],
);
const original = global.fetch;
beforeEach(() => {
  jest.clearAllMocks();
  mockProfile = 'A';
  (RNFS.exists as jest.Mock).mockResolvedValue(false);
});
afterEach(() => {
  global.fetch = original;
});

test('a response from the outgoing profile cannot write into the new cache', async () => {
  global.fetch = jest.fn(async () => {
    mockProfile = 'B';
    return { ok: true, json: async () => style };
  }) as jest.Mock;
  await checkBasemapOnline();
  expect(RNFS.writeFile).not.toHaveBeenCalled();
});
test('an aborted request cannot replace a cached map', async () => {
  const control = new AbortController();
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => {
      control.abort();
      return style;
    },
  })) as jest.Mock;
  await checkBasemapOnline(control.signal);
  expect(RNFS.writeFile).not.toHaveBeenCalled();
});
test('the cached style works on the next offline visit', async () => {
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => style,
  })) as jest.Mock;
  expect(await checkBasemapOnline()).toEqual({
    online: true,
    styleUpdated: true,
  });
  const [file, data] = (RNFS.writeFile as jest.Mock).mock.calls[0];
  expect(file).toBe('/cache/A/maps/remote-style.json');
  (RNFS.exists as jest.Mock).mockImplementation(async path => path === file);
  (RNFS.readFile as jest.Mock).mockResolvedValue(data);
  global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
  expect((await loadBasemap()).mapStyle).toEqual(style);
  expect(global.fetch).not.toHaveBeenCalled();
});
test('packs require a URL and an allowed provider, even when called outside the sheet', async () => {
  const basemap = resolveBasemap({
    config: { styleUrl: mockUrl, allowOfflineDownload: true },
    bundledFiles: [],
    bundledStyle: null,
    remoteStyle: style,
  });
  const options = {
    name: 'Town',
    basemap,
    bounds: [32, 0, 32.01, 0.01] as [number, number, number, number],
    maxZoom: 14,
    onProgress: jest.fn(),
    onError: jest.fn(),
  };
  (OfflineManager.createPack as jest.Mock).mockResolvedValue({ id: 'pack' });
  await downloadOfflineArea(options);
  expect(OfflineManager.createPack).toHaveBeenCalledWith(
    expect.objectContaining({
      mapStyle: mockUrl,
      metadata: expect.objectContaining({ profileId: 'A' }),
    }),
    expect.any(Function),
    expect.any(Function),
  );
  await expect(
    downloadOfflineArea({
      ...options,
      basemap: { ...basemap, mapStyle: buildRasterStyle(undefined, []) },
    }),
  ).rejects.toThrow();
  expect(OfflineManager.createPack).toHaveBeenCalledTimes(1);
});
test('list, resume, delete and profile cleanup respect pack ownership', async () => {
  const packs = ['A', 'B'].map(id => ({
    id,
    metadata: { profileId: id, name: id },
    status: jest.fn(async () => ({ state: 'complete' })),
    resume: jest.fn(),
  }));
  (OfflineManager.getPacks as jest.Mock).mockResolvedValue(packs);
  (OfflineManager.getPack as jest.Mock).mockResolvedValue(packs[1]);
  expect((await listOfflineAreas()).map(p => p.id)).toEqual(['A']);
  await expect(resumeOfflineArea('B')).rejects.toThrow();
  await expect(deleteOfflineArea('B')).rejects.toThrow();
  expect(OfflineManager.deletePack).not.toHaveBeenCalled();
  await removeProfileMaps('B');
  expect(OfflineManager.deletePack).toHaveBeenCalledTimes(1);
  expect(OfflineManager.deletePack).toHaveBeenCalledWith('B');
});

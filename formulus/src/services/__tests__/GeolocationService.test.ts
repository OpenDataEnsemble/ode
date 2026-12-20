jest.mock('@react-native-community/geolocation', () => ({
  getCurrentPosition: jest.fn(),
  watchPosition: jest.fn(() => 7),
  clearWatch: jest.fn(),
}));
jest.mock('../LocationPermissions', () => ({
  ensureLocationPermission: jest.fn(async () => 'granted'),
  hasLocationPermission: jest.fn(async () => true),
}));
jest.mock('react-native-permissions', () => ({
  RESULTS: { GRANTED: 'granted' },
}));
jest.mock('../../webview/FormulusMessageHandlers', () => ({
  appEvents: { emit: jest.fn() },
}));

import Geolocation from '@react-native-community/geolocation';
import { ensureLocationPermission } from '../LocationPermissions';
import { geolocationService as gps } from '../GeolocationService';

const once = Geolocation.getCurrentPosition as jest.Mock;
const watch = Geolocation.watchPosition as jest.Mock;
const position = (accuracy: number, timestamp = Date.now()) => ({
  coords: { latitude: 0.33, longitude: 32.58, accuracy },
  timestamp,
});

beforeEach(() => {
  jest.clearAllMocks();
  once.mockReset();
});

afterEach(() => {
  gps.endObservationSession();
  gps.clearCache();
});

test('one permission prompt, stationary refinement, and no cross-form fix', async () => {
  const close = gps.beginObservationSession();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(ensureLocationPermission).toHaveBeenCalledTimes(1);
  expect(watch.mock.calls[0][2].distanceFilter).toBe(0);
  const update = watch.mock.calls[0][0];
  update(position(1, Date.now() - 60000));
  expect(gps.getCachedLocation()).toBeNull();
  update(position(40));
  update(position(6));
  update(position(24));
  expect((await gps.locationForSave())?.accuracy).toBe(6);
  expect(once).toHaveBeenCalledTimes(1);
  close();
  update(position(3));
  expect(gps.getCachedLocation()).toBeNull();
  expect(Geolocation.clearWatch).toHaveBeenCalledWith(7);
});

test('a watch fix received during a failed first save is retained', async () => {
  gps.beginObservationSession();
  await new Promise(resolve => setTimeout(resolve, 0));
  once.mockImplementationOnce((_ok, fail) => {
    watch.mock.calls[0][0](position(8));
    fail({ code: 3 });
  });
  expect((await gps.locationForSave())?.accuracy).toBe(8);
});

test('a coarse fix gets a bounded retry and never replaces a better reading', async () => {
  gps.beginObservationSession();
  await new Promise(resolve => setTimeout(resolve, 0));
  watch.mock.calls[0][0](position(26));
  once.mockImplementationOnce(ok => ok(position(80)));
  expect((await gps.locationForSave())?.accuracy).toBe(26);
  expect(once.mock.calls[1][2].timeout).toBe(3000);
  once.mockImplementationOnce(ok => ok(position(7)));
  expect((await gps.locationForSave())?.accuracy).toBe(7);
});

test('no GPS permission still permits a save without inventing a fix', async () => {
  (ensureLocationPermission as jest.Mock).mockResolvedValueOnce('denied');
  expect(await gps.locationForSave()).toBeNull();
  expect(once).not.toHaveBeenCalled();
});

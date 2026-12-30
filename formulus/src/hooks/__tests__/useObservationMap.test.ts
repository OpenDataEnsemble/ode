import { act, renderHook } from '@testing-library/react-native';
import { useObservationMap } from '../useObservationMap';
const mockList = jest.fn();
jest.mock('../../services/FormService', () => ({
  FormService: {
    getInstance: async () => ({ listObservationMapPoints: mockList }),
  },
}));
jest.mock('../../maps/BasemapService', () => ({
  loadBasemap: async () => ({ usesBundledStyle: true }),
  checkBasemapOnline: jest.fn(),
}));
jest.mock('../../diagnostics/logger', () => ({ logger: { error: jest.fn() } }));
const resultA = {
  points: [{ observationId: 'A' }],
  total: 1,
  truncated: false,
  withoutLocation: 0,
  missingSynced: 0,
};
const render = (formType: string) =>
  useObservationMap(true, { formType, syncStatus: 'all', search: '' });
async function tick() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(260);
  });
}
beforeEach(() => {
  jest.useFakeTimers();
  mockList.mockReset();
});
afterEach(() => jest.useRealTimers());
test('an unsuccessful filter change hides old points and offers a fresh query', async () => {
  mockList
    .mockResolvedValueOnce(resultA)
    .mockRejectedValueOnce(new Error('failed'))
    .mockResolvedValueOnce({ ...resultA, points: [], total: 0 });
  const { result, rerender } = await renderHook(render, { initialProps: 'A' });
  await tick();
  expect(result.current.points).toEqual(resultA.points);
  await rerender('B');
  expect(result.current.points).toEqual([]);
  await tick();
  expect(result.current.error).toBe(true);
  expect(result.current.points).toEqual([]);
  await act(() => result.current.refresh());
  await tick();
  expect(result.current.error).toBe(false);
  expect(result.current.total).toBe(0);
});
test('a slow response cannot replace the active selection', async () => {
  let finish!: (value: typeof resultA) => void;
  mockList
    .mockReturnValueOnce(
      new Promise(res => {
        finish = res;
      }),
    )
    .mockResolvedValueOnce({ ...resultA, points: [], total: 0 });
  const { result, rerender } = await renderHook(render, { initialProps: 'A' });
  await tick();
  await rerender('B');
  await tick();
  await act(async () => finish(resultA));
  expect(result.current.points).toEqual([]);
});

test('refresh retains markers and indicates only a slow request', async () => {
  let finish!: (value: typeof resultA) => void;
  mockList.mockResolvedValueOnce(resultA).mockReturnValueOnce(
    new Promise(resolve => {
      finish = resolve;
    }),
  );
  const { result } = await renderHook(render, { initialProps: 'A' });
  await tick();
  await act(() => result.current.refresh());
  await tick();
  expect(result.current.points).toEqual(resultA.points);
  expect(result.current.refreshing).toBe(false);
  await tick();
  expect(result.current.refreshing).toBe(true);
  await act(async () => finish(resultA));
  expect(result.current.refreshing).toBe(false);
});

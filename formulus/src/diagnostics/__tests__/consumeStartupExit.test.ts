import { consumePendingDirtyExit } from '../consumeDirtyExit';
import { consumeStartupExit } from '../consumeStartupExit';

jest.mock('../consumeDirtyExit', () => ({
  consumePendingDirtyExit: jest.fn(),
}));

test('a remount hands off a prior exit without reading the current heartbeat', async () => {
  const dirty = {
    source: 'heartbeat',
    timestamp: '2026-01-01',
    reason: 'exit',
  } as const;
  (consumePendingDirtyExit as jest.Mock).mockResolvedValue(dirty);
  const abandoned = consumeStartupExit(() => false);
  const current = consumeStartupExit(() => true);
  expect(await abandoned).toBeNull();
  expect(await current).toEqual(dirty);
  for (let i = 0; i < 20; i++)
    expect(await consumeStartupExit(() => true)).toBeNull();
  expect(consumePendingDirtyExit).toHaveBeenCalledTimes(1);
});

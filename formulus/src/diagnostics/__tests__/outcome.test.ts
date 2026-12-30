import { recordOutcome } from '../outcome';
import { logger } from '../logger';
jest.mock('../logger', () => ({
  logger: { breadcrumb: jest.fn(async () => {}) },
}));
test('outcome excludes native errors and captured data', () => {
  recordOutcome('audio', { status: 'error', message: 'private' });
  recordOutcome('audio', { status: 'success', data: 'private' });
  expect(logger.breadcrumb).toHaveBeenCalledWith('audio', 'failed', {
    phase: 'failed',
    success: false,
  });
  expect(
    JSON.stringify((logger.breadcrumb as jest.Mock).mock.calls),
  ).not.toContain('private');
});

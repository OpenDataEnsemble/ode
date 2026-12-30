import { expect, it } from 'vitest';
import { formatDurationSeconds, formatDurationHuman } from './durationFormat';
it('carries rounded seconds into minutes and hours', () => {
  expect(formatDurationSeconds(59.97)).toBe('01:00.0');
  expect(formatDurationSeconds(3599.999)).toBe('01:00:00.0');
  expect(formatDurationSeconds(59.94)).toBe('00:59.9');
  expect(formatDurationHuman(59.99)).toBe('1 min');
});

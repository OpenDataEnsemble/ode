// @vitest-environment jsdom
import React from 'react';
import {
  render,
  screen,
  fireEvent,
  cleanup,
  act,
} from '@testing-library/react';
import { it, vi, expect, afterEach } from 'vitest';
import DurationControl from './DurationControl';
vi.mock('../../App', () => ({ useFormContext: () => ({}) }));
vi.mock('../../theme/tokens-adapter', () => ({
  tokens: { color: { semantic: { success: { '600': 'green' } } } },
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it('pauses and resumes without losing time and distinguishes reset from clearing the answer', () => {
  vi.useFakeTimers();
  const onChange = vi.fn();
  render(
    <DurationControl
      enabled
      hasError={false}
      value={5.8}
      onChange={onChange}
      schema={{ duration: { allowManualEntry: false } }}
    />,
  );
  const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));
  const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  click('Start');
  tick(2000);
  click('Pause');
  tick(500);
  click('Resume');
  tick(1200);
  click('Pause');
  expect(screen.getByRole('timer').textContent).toBe('00:03.2');
  click('Save');
  expect(onChange).toHaveBeenCalledWith(3.2);
  click('Reset timer');
  click('Reset');
  tick(500);
  expect(screen.getByRole('timer').textContent).toBe('00:00.0');
  expect(onChange).toHaveBeenCalledTimes(1);
  click('Clear saved answer');
  click('Clear answer');
  expect(onChange).toHaveBeenLastCalledWith(undefined);
});

// @vitest-environment jsdom
import { StrictMode } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  FormOpeningPaintMark,
  reportFormOpening,
  readDraftForOpening,
} from './FormOpeningPaintMark';

const postMessage = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('ReactNativeWebView', { postMessage });
  postMessage.mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('reports picker and form paint opportunities separately from initialization', () => {
  const { rerender } = render(
    <FormOpeningPaintMark operationId="parent" stage="picker" />,
  );
  act(() => vi.advanceTimersToNextFrame());
  expect(postMessage).not.toHaveBeenCalled();
  act(() => vi.advanceTimersToNextFrame());
  reportFormOpening('parent', 'choice', 0);
  reportFormOpening('parent', 'initialized');
  rerender(<FormOpeningPaintMark operationId="parent" stage="render" />);
  act(() => vi.advanceTimersToNextFrame());
  act(() => vi.advanceTimersToNextFrame());
  expect(
    postMessage.mock.calls.map(([message]) => JSON.parse(message)),
  ).toEqual(
    ['picker', 'choice', 'initialized', 'render'].map(stage => ({
      type: '__odeFormOpening',
      operationId: 'parent',
      stage,
      ...(stage === 'choice' && { draftReadMs: 0 }),
    })),
  );
});

it('does not acknowledge an unmounted branch or an uninstrumented caller', () => {
  const { rerender } = render(
    <FormOpeningPaintMark operationId="closed" stage="picker" />,
  );
  act(() => vi.advanceTimersToNextFrame());
  rerender(<FormOpeningPaintMark stage="render" />);
  act(() => vi.advanceTimersToNextFrame());
  expect(postMessage).not.toHaveBeenCalled();
});

it('reports the synchronous duration only when the selected draft is found', () => {
  let time = 10;
  const now = vi.spyOn(performance, 'now').mockImplementation(() => time);
  const draft = { id: 'private' };
  expect(
    readDraftForOpening('opening', () => {
      time += 120;
      return draft;
    }),
  ).toBe(draft);
  expect(postMessage).toHaveBeenCalledExactlyOnceWith(
    JSON.stringify({
      type: '__odeFormOpening',
      operationId: 'opening',
      stage: 'choice',
      draftReadMs: 120,
    }),
  );
  expect(readDraftForOpening('opening', () => null)).toBeNull();
  expect(postMessage).toHaveBeenCalledTimes(1);
  expect(now).toHaveBeenCalledTimes(3);
});

it('acknowledges once after StrictMode replays the effect', () => {
  render(
    <StrictMode>
      <FormOpeningPaintMark operationId="opening" stage="render" />
    </StrictMode>,
  );
  act(() => vi.advanceTimersToNextFrame());
  expect(postMessage).not.toHaveBeenCalled();
  act(() => vi.advanceTimersToNextFrame());
  act(() => vi.advanceTimersToNextFrame());
  expect(postMessage).toHaveBeenCalledTimes(1);
});

it('suppresses a scheduled paint acknowledgment after its session retires', () => {
  const isCurrent = vi.fn(() => false);
  render(
    <FormOpeningPaintMark
      operationId="retired"
      stage="render"
      isCurrent={isCurrent}
    />,
  );
  act(() => vi.advanceTimersToNextFrame());
  act(() => vi.advanceTimersToNextFrame());
  expect(isCurrent).toHaveBeenCalledWith('retired');
  expect(postMessage).not.toHaveBeenCalled();
});

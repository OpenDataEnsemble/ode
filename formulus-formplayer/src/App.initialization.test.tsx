// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from './App';
import type { FormInitData } from './types/FormulusInterfaceDefinition';
import { loadExtensions } from './services/ExtensionsLoader';

vi.mock('./services/ExtensionsLoader', () => ({ loadExtensions: vi.fn() }));

const postMessage = vi.fn();
const request: FormInitData = {
  operationId: 'original',
  formType: 'person',
  observationId: null,
  savedData: {},
  params: { profileId: 'test' },
  formSchema: { type: 'object' },
  extensions: { functions: {}, renderers: {}, basePath: '' },
  skipDraftSelection: true,
};

beforeEach(() => {
  vi.stubGlobal('__odeProfileId', 'test');
  vi.stubGlobal('ReactNativeWebView', { postMessage });
  postMessage.mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it.each(['success', 'failure'] as const)(
  'ignores duplicate init and suppresses stale extension %s in the actual app',
  async outcome => {
    const load =
      Promise.withResolvers<Awaited<ReturnType<typeof loadExtensions>>>();
    vi.mocked(loadExtensions).mockReturnValueOnce(load.promise);
    const screen = render(<App />);
    const init = (
      window as Window & {
        onFormInit: (data: FormInitData) => { status: string };
      }
    ).onFormInit;

    await act(async () => {
      expect(init(request).status).toBe('ok');
      expect(init({ ...request }).status).toBe('ignored');
    });
    expect(loadExtensions).toHaveBeenCalledTimes(1);
    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
      if (outcome === 'success') {
        load.resolve({
          functions: new Map(),
          renderers: [],
          definitions: {},
          errors: [],
        });
      } else {
        load.reject(new Error('obsolete extension error'));
      }
    });
    const messages = postMessage.mock.calls.map(([message]) =>
      JSON.parse(message),
    );
    expect(messages).toContainEqual({ type: 'formplayerReadyToReceiveInit' });
    expect(messages).not.toContainEqual(
      expect.objectContaining({ type: 'formplayerInitialized' }),
    );
    expect(messages).not.toContainEqual(
      expect.objectContaining({ type: '__odeFormOpening' }),
    );
    expect(screen.queryByText(/obsolete extension error/i)).toBeNull();
  },
);

it('clears the extended init timeout when the document retires', () => {
  vi.useFakeTimers();
  try {
    render(<App />);
    act(() => vi.advanceTimersByTime(20_000));
    window.dispatchEvent(new Event('pagehide'));
    act(() => vi.advanceTimersByTime(5_000));
    expect(
      postMessage.mock.calls.map(([message]) => JSON.parse(message)),
    ).toEqual([{ type: 'formplayerReadyToReceiveInit' }]);
  } finally {
    vi.useRealTimers();
  }
});

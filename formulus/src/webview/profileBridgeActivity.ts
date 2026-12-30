import { recordOutcome } from '../diagnostics/outcome';
import { profileActivity } from '../profiles/ProfileActivity';

type HandlerMap<T> = { [K in keyof T]: (...args: never[]) => unknown };
export type TrackedHandlers<T extends HandlerMap<T>> = {
  [K in keyof T]: (
    ...args: Parameters<T[K]>
  ) => Promise<Awaited<ReturnType<T[K]>>>;
};

/** Gate before invoking handlers, outside their error-to-result conversions. */
export function trackProfileHandlers<T extends HandlerMap<T>>(
  handlers: T,
): TrackedHandlers<T> {
  return Object.fromEntries(
    Object.entries(handlers).map(([name, handler]) => [
      name,
      (...args: unknown[]) =>
        profileActivity.run(`WebView: ${name}`, async () => {
          const call = handler as (...values: unknown[]) => unknown;
          if (name !== 'onRequestAudio') return call(...args);
          try {
            const result = await call(...args);
            recordOutcome('audio', result);
            return result;
          } catch (error) {
            recordOutcome('audio', { status: 'error' });
            throw error;
          }
        }),
    ]),
  ) as unknown as TrackedHandlers<T>;
}

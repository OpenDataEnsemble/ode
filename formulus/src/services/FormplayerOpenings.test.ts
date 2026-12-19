import { FormplayerOpenings } from './FormplayerOpenings';
import { deferred } from './testUtils/profileMocks';

const form = { id: 'person' };
const makeOpening = () => ({
  loadSpecs: jest.fn(async () => [form]),
  mount: jest.fn(),
  getInitializer: jest.fn<(() => Promise<void>) | undefined, []>(),
  showFailure: jest.fn(),
});

const settle = jest.fn();
let openings: FormplayerOpenings;

beforeEach(() => {
  jest.useFakeTimers();
  settle.mockClear();
  openings = new FormplayerOpenings(settle);
});

afterEach(() => {
  openings.dispose();
  jest.useRealTimers();
});

test('close before the modal ref attaches clears polling and settles exactly once', async () => {
  const opening = makeOpening();
  await openings.open('first', form.id, opening);
  expect(jest.getTimerCount()).toBe(1);
  expect(openings.close('first')).toBe(true);
  expect(openings.close('first')).toBe(false);
  expect(jest.getTimerCount()).toBe(0);
  jest.runAllTimers();
  expect(opening.getInitializer).toHaveBeenCalledTimes(1);
  expect(settle).toHaveBeenCalledTimes(1);
  expect(settle).toHaveBeenCalledWith(
    'first',
    expect.objectContaining({ status: 'cancelled', formType: form.id }),
  );
});

test('closing during the 200 ms delay never invokes the modal', async () => {
  const opening = makeOpening();
  const initialize = jest.fn(async () => {});
  opening.getInitializer.mockReturnValue(initialize);
  await openings.open('first', form.id, opening);
  jest.advanceTimersByTime(199);
  openings.close('first');
  jest.advanceTimersByTime(1);
  expect(initialize).not.toHaveBeenCalled();
  expect(jest.getTimerCount()).toBe(0);
});

test('initializes the current handle after ref polling and the full delay', async () => {
  const opening = makeOpening();
  const obsolete = jest.fn(async () => {});
  const current = jest.fn(async () => {});
  await openings.open('first', form.id, opening);
  opening.getInitializer.mockReturnValue(obsolete);
  jest.advanceTimersByTime(99);
  expect(opening.getInitializer).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(1);
  opening.getInitializer.mockReturnValue(current);
  jest.advanceTimersByTime(199);
  expect(current).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(current).toHaveBeenCalledTimes(1);
  expect(obsolete).not.toHaveBeenCalled();
  expect(settle).not.toHaveBeenCalled();
});

test('retries ref lookup when the handle detaches during the delay', async () => {
  const opening = makeOpening();
  const obsolete = jest.fn(async () => {});
  const replacement = jest.fn(async () => {});
  opening.getInitializer.mockReturnValue(obsolete);
  await openings.open('first', form.id, opening);
  opening.getInitializer.mockReturnValue(undefined);
  jest.advanceTimersByTime(200);
  opening.getInitializer.mockReturnValue(replacement);
  jest.advanceTimersByTime(299);
  expect(replacement).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(replacement).toHaveBeenCalledTimes(1);
  expect(obsolete).not.toHaveBeenCalled();
});

test('polling exhaustion settles the operation after twenty retries', async () => {
  const opening = makeOpening();
  await openings.open('first', form.id, opening);
  jest.advanceTimersByTime(1999);
  expect(settle).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(opening.getInitializer).toHaveBeenCalledTimes(21);
  expect(opening.showFailure).toHaveBeenCalledTimes(1);
  expect(settle).toHaveBeenCalledWith(
    'first',
    expect.objectContaining({ status: 'error' }),
  );
  expect(openings.isLive('first')).toBe(false);
  expect(jest.getTimerCount()).toBe(0);
});

test.each([
  ['empty catalog', async () => [], 'No Forms Available'],
  ['missing form', async () => [{ id: 'other' }], 'Form Not Found'],
  [
    'failed lookup',
    async () => {
      throw new Error('lookup failed');
    },
    'Error',
  ],
] as const)(
  '%s settles only the originating operation',
  async (_name, loadSpecs, title) => {
    const opening = makeOpening();
    await openings.open('first', form.id, { ...opening, loadSpecs });
    expect(opening.mount).not.toHaveBeenCalled();
    expect(opening.showFailure).toHaveBeenCalledWith(title, expect.any(String));
    expect(settle).toHaveBeenCalledTimes(1);
    expect(settle).toHaveBeenCalledWith(
      'first',
      expect.objectContaining({ status: 'error', formType: form.id }),
    );
    expect(openings.isLive('first')).toBe(false);
  },
);

test.each(['close', 'dispose'] as const)(
  '%s during lookup suppresses a stale mount or failure dialog',
  async retire => {
    const lookup = deferred<(typeof form)[]>();
    const opening = makeOpening();
    const opened = openings.open('first', form.id, {
      ...opening,
      loadSpecs: () => lookup.promise,
    });
    openings[retire]('first');
    if (retire === 'close') lookup.resolve([form]);
    else lookup.reject(new Error('obsolete lookup'));
    await opened;
    expect(opening.mount).not.toHaveBeenCalled();
    expect(opening.showFailure).not.toHaveBeenCalled();
    expect(settle).toHaveBeenCalledTimes(1);
    expect(settle).toHaveBeenCalledWith(
      'first',
      expect.objectContaining({ status: 'cancelled' }),
    );
  },
);

test('host teardown cancels timers for all pending entries', async () => {
  const polling = makeOpening();
  const delayed = makeOpening();
  const initialize = jest.fn(async () => {});
  delayed.getInitializer.mockReturnValue(initialize);
  await openings.open('parent', form.id, polling);
  await openings.open('child', form.id, delayed);
  openings.dispose();
  jest.runAllTimers();
  expect(initialize).not.toHaveBeenCalled();
  expect(polling.getInitializer).toHaveBeenCalledTimes(1);
  expect(settle.mock.calls.map(([id]) => id)).toEqual(['parent', 'child']);
});

test('a same-form child closes independently while the covered parent still initializes', async () => {
  const parent = makeOpening();
  const child = makeOpening();
  const initializeParent = jest.fn(async () => {});
  const initializeChild = jest.fn(async () => {});
  parent.getInitializer.mockReturnValue(initializeParent);
  child.getInitializer.mockReturnValue(initializeChild);
  await openings.open('parent', form.id, parent);
  await openings.open('child', form.id, child);
  jest.advanceTimersByTime(200);
  expect(initializeParent).toHaveBeenCalledTimes(1);
  expect(initializeChild).toHaveBeenCalledTimes(1);
  expect(openings.isLive('child')).toBe(true);
  openings.close('child');
  expect(openings.isLive('parent')).toBe(true);
  expect(settle.mock.calls.map(([id]) => id)).toEqual(['child']);
});

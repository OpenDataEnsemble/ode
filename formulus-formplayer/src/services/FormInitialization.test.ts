import { expect, it, vi } from 'vitest';
import { FormInitialization } from './FormInitialization';

it('accepts one owned request and starts it only once after draft choice', () => {
  const initialization = new FormInitialization<{ operationId?: string }>();
  const request = { operationId: 'parent' };
  expect(initialization.accept(request)).toBe(true);
  expect(initialization.accept({ ...request })).toBe(false);
  expect(initialization.accept({ operationId: 'child' })).toBe(false);
  expect(initialization.start({ ...request })).toBeUndefined();
  expect(initialization.start(request)?.()).toBe(true);
  expect(initialization.start(request)).toBeUndefined();
  expect(initialization.owns('parent')).toBe(true);
});

it.each(['success', 'failure'])(
  'discards late %s for a retired request',
  async outcome => {
    const initialization = new FormInitialization<{ operationId?: string }>();
    const original = { operationId: 'original' };
    initialization.accept(original);
    const isCurrent = initialization.start(original)!;
    const publish = vi.fn();
    let complete!: () => void;
    const work = new Promise<void>(resolve => {
      complete = resolve;
    }).then(() => {
      if (isCurrent()) publish(outcome);
    });
    initialization.retire();
    expect(initialization.accept(original)).toBe(false);
    initialization.activate();
    const successor = { operationId: 'successor' };
    expect(initialization.accept(successor)).toBe(true);
    expect(initialization.start(successor)?.()).toBe(true);
    complete();
    await work;
    expect(publish).not.toHaveBeenCalled();
    expect(initialization.owns('original')).toBe(false);
  },
);

it('preserves unscoped Desktop and mock requests while invalidating older work', () => {
  const initialization = new FormInitialization<{ operationId?: string }>();
  const first = {};
  const second = {};
  expect(initialization.accept(first)).toBe(true);
  const firstIsCurrent = initialization.start(first)!;
  expect(initialization.accept(second)).toBe(true);
  expect(firstIsCurrent()).toBe(false);
  expect(initialization.start(second)?.()).toBe(true);
});

// @vitest-environment jsdom
import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { JsonForms } from '@jsonforms/react';
import { afterEach, expect, it, vi } from 'vitest';
import { customRenderers } from '../App';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function open(initial = '') {
  vi.useFakeTimers();
  const changed = vi.fn();
  render(
    <JsonForms
      schema={{ type: 'object', properties: { 'slash/~': { type: 'string' } } }}
      uischema={{ type: 'Control', scope: '#/properties/slash~1~0' }}
      data={{ 'slash/~': initial }}
      renderers={customRenderers}
      onChange={changed}
    />,
  );
  const field = screen.getByRole('textbox');
  fireEvent.focus(field);
  return { field, changed };
}

it('retains the second character when the previous update is due in the same render', () => {
  const { field, changed } = open();
  fireEvent.change(field, { target: { value: 'd' } });
  act(() => {
    vi.advanceTimersByTime(300);
    fireEvent.change(field, { target: { value: 'du' } });
  });
  expect(field).toHaveValue('du');
  act(() => {
    vi.advanceTimersByTime(300);
  });
  act(() => {
    vi.advanceTimersByTime(20);
  });
  expect(changed.mock.lastCall?.[0].data).toEqual({ 'slash/~': 'du' });
});

it('never restores pending input after clear', () => {
  const { field, changed } = open('first');
  fireEvent.change(field, { target: { value: 'next' } });
  fireEvent.pointerEnter(field.parentElement!);
  fireEvent.click(screen.getByLabelText('Clear input field'));
  act(() => {
    vi.advanceTimersByTime(500);
  });
  act(() => {
    vi.advanceTimersByTime(20);
  });
  expect(field).toHaveValue('');
  expect(changed.mock.lastCall?.[0].data).toEqual({});
});

it('commits a rapid paste and deletion before leaving the field', () => {
  const { field, changed } = open();
  fireEvent.change(field, { target: { value: 'Kampala ✓' } });
  fireEvent.blur(field);
  act(() => {
    vi.advanceTimersByTime(20);
  });
  expect(changed.mock.lastCall?.[0].data).toEqual({ 'slash/~': 'Kampala ✓' });
  fireEvent.focus(field);
  fireEvent.change(field, { target: { value: '' } });
  fireEvent.blur(field);
  act(() => {
    vi.advanceTimersByTime(20);
  });
  expect(changed.mock.lastCall?.[0].data).toEqual({});
});

it('keeps multiline entry, length limits and read-only protection', () => {
  const schema = {
    type: 'object',
    properties: { note: { type: 'string', maxLength: 20 } },
  };
  const uischema = {
    type: 'Control',
    scope: '#/properties/note',
    options: { restrict: true },
  };
  const props = {
    schema,
    uischema,
    data: { note: 'Line one' },
    config: { multi: true },
    renderers: customRenderers,
  };
  const { rerender } = render(<JsonForms {...props} />);
  const input = screen.getByRole('textbox');
  expect(input.tagName).toBe('TEXTAREA');
  expect(input).toHaveAttribute('maxlength', '20');
  fireEvent.change(input, { target: { value: 'One\nTwo' } });
  expect(input).toHaveValue('One\nTwo');
  rerender(<JsonForms {...props} readonly />);
  expect(screen.getByRole('textbox')).toBeDisabled();
  expect(screen.queryByLabelText('Clear input field')).toBeNull();
});

it.each(['hidden', 'removed'])(
  'handles a pending write when the field is %s without blur',
  mode => {
    vi.useFakeTimers();
    const changed = vi.fn();
    const props = {
      schema: {
        type: 'object',
        properties: { note: { type: 'string' }, flag: { type: 'boolean' } },
      },
      data: { note: 'initial', flag: true },
      renderers: customRenderers,
      onChange: changed,
    };
    const field = { type: 'Control', scope: '#/properties/note' };
    const { rerender } = render(<JsonForms {...props} uischema={field} />);
    const input = screen.getByRole('textbox');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'pending' } });
    const next =
      mode === 'removed'
        ? { type: 'VerticalLayout', elements: [] }
        : {
            ...field,
            rule: {
              effect: 'HIDE',
              condition: {
                scope: '#/properties/flag',
                schema: { const: true },
              },
            },
          };
    rerender(<JsonForms {...props} uischema={next} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(changed.mock.lastCall?.[0].data.note).toBe(
      mode === 'removed' ? 'pending' : undefined,
    );
    act(() => {
      vi.advanceTimersByTime(400);
    });
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(changed.mock.lastCall?.[0].data.note).toBe(
      mode === 'removed' ? 'pending' : undefined,
    );
  },
);

// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import FormulusClient from '../services/FormulusInterface';
import type { FormInitData } from '../types/FormulusInterfaceDefinition';

const schema = {
  type: 'object',
  properties: {
    patient_id: { type: 'string', title: 'Patient ID' },
    patient_id_notes: { type: 'string', title: 'Patient ID notes' },
    name: { type: 'string', title: 'Name' },
  },
  required: ['patient_id', 'name'],
};

async function openForm(
  savedData: Record<string, unknown>,
  {
    skipFinalize = false,
    includeNotes = true,
    headerFields = [] as string[],
    laterControl = false,
    errorMessage = undefined as
      | string
      | { required: Record<string, string> }
      | undefined,
  } = {},
) {
  const formInitData = {
    formType: 'synthetic-required-fields',
    params: { profileId: 'synthetic-test-profile' },
    formSchema: errorMessage ? { ...schema, errorMessage } : schema,
    uiSchema: {
      type: 'SwipeLayout',
      options: { headerFields },
      elements: [
        {
          type: 'Group',
          label: 'Sample page',
          elements: [
            { type: 'Control', scope: '#/properties/name' },
            ...(includeNotes
              ? [{ type: 'Control', scope: '#/properties/patient_id_notes' }]
              : []),
          ],
        },
        ...(laterControl
          ? [
              {
                type: 'Group',
                label: 'Patient details',
                elements: [
                  { type: 'Control', scope: '#/properties/patient_id' },
                ],
              },
            ]
          : []),
      ],
    },
    savedData,
    skipFinalize,
    skipDraftSelection: true,
  } as FormInitData;
  return initializeForm(formInitData);
}

async function initializeForm(formInitData: FormInitData) {
  const submit = vi
    .spyOn(FormulusClient.prototype, 'submitObservationWithContext')
    .mockResolvedValue('synthetic-observation');
  vi.stubGlobal('ReactNativeWebView', { postMessage: vi.fn() });
  vi.stubGlobal('__odeProfileId', formInitData.params.profileId);
  vi.stubGlobal('__formplayerOnInitRegistered', false);
  render(<App />);
  await waitFor(() => expect(window.onFormInit).toBeTypeOf('function'));
  await act(async () => window.onFormInit?.(formInitData));
  await findNameInput();
  return submit;
}

function findNameInput() {
  return waitFor(() => {
    const input = document.getElementById('#/properties/name');
    expect(input).toBeInstanceOf(HTMLInputElement);
    return input as HTMLInputElement;
  });
}

async function showFinalize(page = 1) {
  await act(async () => {
    window.dispatchEvent(
      new CustomEvent('navigateToPage', { detail: { page } }),
    );
  });
  return screen.findByRole('button', { name: 'Finalize' });
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('required field finalization', () => {
  it.each([true, false])(
    'explains a missing control with or without a similarly named field (%s)',
    async includeNotes => {
      const submit = await openForm({ name: 'Example' }, { includeNotes });
      const finalize = await showFinalize();
      expect(screen.getByRole('note')).toHaveTextContent(
        'The required field Patient ID (/patient_id) is not available in this form. Contact your project lead.',
      );
      expect(
        screen.queryByRole('button', { name: /^Patient ID:/ }),
      ).not.toBeInTheDocument();
      expect(finalize).toBeDisabled();
      await userEvent.click(finalize);
      expect(submit).not.toHaveBeenCalled();
    },
  );

  it('shows a non-interactive diagnostic for a header-only required field', async () => {
    const submit = await openForm(
      { name: 'Example' },
      { headerFields: ['patient_id'] },
    );
    expect(await showFinalize()).toBeDisabled();
    expect(screen.getByRole('note')).toHaveTextContent(
      'Patient ID (/patient_id)',
    );
    expect(submit).not.toHaveBeenCalled();
  });

  it('navigates by keyboard to a required header field with a later control', async () => {
    await openForm(
      { name: 'Example' },
      {
        headerFields: ['patient_id'],
        laterControl: true,
      },
    );
    expect(await showFinalize(2)).toBeDisabled();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    screen
      .getByRole('button', { name: /Patient ID: This field is required/i })
      .focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(document.getElementById('#/properties/patient_id')).toBeInstanceOf(
        HTMLInputElement,
      ),
    );
  });

  it.each([false, true])(
    'preserves an AJV-authored message and requires a real control to navigate (%s)',
    async laterControl => {
      const message = 'Enter the patient identifier.';
      const submit = await openForm(
        { name: 'Example' },
        {
          errorMessage: { required: { patient_id: message } },
          laterControl,
        },
      );
      const finalizePage = laterControl ? 2 : 1;
      expect(await showFinalize(finalizePage)).toBeDisabled();
      expect(submit).not.toHaveBeenCalled();
      if (!laterControl) {
        expect(screen.getByRole('note')).toHaveTextContent(message);
        expect(screen.getByRole('note')).toHaveTextContent(
          'Patient ID (/patient_id)',
        );
        expect(
          screen.queryByRole('button', { name: message }),
        ).not.toBeInTheDocument();
        return;
      }

      await userEvent.click(screen.getByRole('button', { name: message }));
      const input = await waitFor(() => {
        const field = document.getElementById('#/properties/patient_id');
        expect(field).toBeInstanceOf(HTMLInputElement);
        return field as HTMLInputElement;
      });
      await userEvent.type(input, 'dummy-id');
      const finalize = await showFinalize(finalizePage);
      await waitFor(() => expect(finalize).toBeEnabled());
      await userEvent.click(finalize);
      await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    },
  );

  it('keeps a genuine AJV wrapper covering multiple required fields non-interactive', async () => {
    const message = 'Enter the required details.';
    const submit = await openForm(
      {},
      { errorMessage: message, laterControl: true },
    );
    expect(await showFinalize(2)).toBeDisabled();
    const note = screen.getByRole('note');
    expect(note).toHaveTextContent(message);
    expect(note).toHaveTextContent('contact your project lead');
    expect(note).not.toHaveTextContent('/patient_id');
    expect(
      screen.queryByRole('button', { name: message }),
    ).not.toBeInTheDocument();
    expect(submit).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'protects the form object when an empty-name control is unsupported (nested: %s)',
    async nested => {
      const emptyField = { type: 'string', title: 'Empty-name field' };
      const emptyProperties = {
        properties: { '': emptyField },
        required: [''],
      };
      const name = { type: 'string', title: 'Name' };
      const submit = await initializeForm({
        formType: 'synthetic-empty-name',
        params: { profileId: 'synthetic-test-profile' },
        formSchema: nested
          ? {
              type: 'object',
              properties: {
                name,
                group: { type: 'object', ...emptyProperties },
              },
            }
          : {
              type: 'object',
              ...emptyProperties,
              properties: { name, '': emptyField },
            },
        uiSchema: {
          type: 'SwipeLayout',
          elements: [
            {
              type: 'Group',
              elements: [
                { type: 'Control', scope: '#/properties/name' },
                {
                  type: 'Control',
                  scope: nested
                    ? '#/properties/group/properties/'
                    : '#/properties/',
                },
              ],
            },
          ],
        },
        savedData: nested
          ? { name: 'Preserved name', group: {} }
          : { name: 'Preserved name' },
        skipDraftSelection: true,
      } as FormInitData);

      const finalize = await showFinalize();
      expect(finalize).toBeDisabled();
      expect(screen.getByRole('note')).toHaveTextContent(
        nested ? '/group/' : '(/)',
      );
      expect(
        screen.queryByRole('button', { name: /Empty-name field:.*required/i }),
      ).not.toBeInTheDocument();
      await userEvent.click(finalize);
      expect(submit).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole('button', { name: 'Previous' }));
      expect(await findNameInput()).toHaveValue('Preserved name');
    },
  );

  it.each([
    [
      'explicit',
      {
        type: 'VerticalLayout',
        elements: [{ type: 'Control', scope: '#/properties/id' }],
      },
      true,
    ],
    [
      'similarly named',
      {
        type: 'VerticalLayout',
        elements: [{ type: 'Control', scope: '#/properties/id_notes' }],
      },
      false,
    ],
    ['GENERATE', 'GENERATE', true],
    ['DEFAULT', 'DEFAULT', true],
    ['REGISTERED fallback', 'REGISTERED', true],
    ['unknown selector', 'UNRECOGNIZED', false],
  ] as const)(
    'uses the actual array editor for %s detail',
    async (_label, detail, actionable) => {
      const submit = await initializeForm({
        formType: 'synthetic-array-detail',
        params: { profileId: 'synthetic-test-profile' },
        formSchema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            people: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string', title: 'Record identifier' },
                  id_notes: { type: 'string', title: 'ID notes' },
                },
                required: ['id'],
              },
            },
          },
        },
        uiSchema: {
          type: 'SwipeLayout',
          elements: [
            {
              type: 'Group',
              elements: [{ type: 'Control', scope: '#/properties/name' }],
            },
            {
              type: 'Group',
              elements: [
                {
                  type: 'Control',
                  scope: '#/properties/people',
                  options: { detail },
                },
              ],
            },
          ],
        },
        savedData: {
          name: 'Preserved name',
          people: [{ id_notes: 'Keep these notes' }],
        },
        skipDraftSelection: true,
      } as FormInitData);

      expect(await showFinalize(2)).toBeDisabled();
      const errorButton = screen.queryByRole('button', {
        name: /Record identifier: This field is required/i,
      });
      if (!actionable) {
        expect(errorButton).not.toBeInTheDocument();
        expect(screen.getByRole('note')).toHaveTextContent('/people/0/id');
        expect(submit).not.toHaveBeenCalled();
        return;
      }

      expect(screen.queryByRole('note')).not.toBeInTheDocument();
      await userEvent.click(errorButton!);
      if (detail !== 'DEFAULT') {
        const expand = await waitFor(() => {
          const button = document.querySelector<HTMLButtonElement>(
            'button[aria-expanded="false"]',
          );
          expect(button).toBeInTheDocument();
          return button!;
        });
        await userEvent.click(expand);
      }
      // The explicit detail and both generated layouts place the ID first.
      const [input] = await screen.findAllByRole('textbox');
      await userEvent.type(input, 'dummy-id');
      const finalize = await showFinalize(2);
      await waitFor(() => expect(finalize).toBeEnabled());
      await userEvent.click(finalize);
      await waitFor(() =>
        expect(submit).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            name: 'Preserved name',
            people: [{ id: 'dummy-id', id_notes: 'Keep these notes' }],
          }),
        ),
      );
    },
  );

  it.each([
    ['état', 'état', true],
    ['état', '%C3%A9tat', false],
    ['%C3%A9tat', '%C3%A9tat', true],
    ['slash/~', 'slash~1~0', true],
  ] as const)(
    'matches required field %s to literal renderer scope %s',
    async (key, suffix, actionable) => {
      const submit = await initializeForm({
        formType: 'synthetic-scope-encoding',
        params: { profileId: 'synthetic-test-profile' },
        formSchema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            [key]: { type: 'string', title: 'Required value' },
            ...(!actionable
              ? {
                  [suffix]: { type: 'string', title: 'Separate percent field' },
                }
              : {}),
          },
          required: [key],
        },
        uiSchema: {
          type: 'SwipeLayout',
          elements: [
            {
              type: 'Group',
              elements: [{ type: 'Control', scope: '#/properties/name' }],
            },
            {
              type: 'Group',
              elements: [{ type: 'Control', scope: `#/properties/${suffix}` }],
            },
          ],
        },
        savedData: { name: 'Preserved name' },
        skipDraftSelection: true,
      } as FormInitData);

      expect(await showFinalize(2)).toBeDisabled();
      const action = screen.queryByRole('button', {
        name: /Required value: This field is required/i,
      });
      if (actionable) {
        expect(action).toBeInTheDocument();
        await userEvent.click(action!);
      } else {
        expect(action).not.toBeInTheDocument();
        expect(screen.getByRole('note')).toHaveTextContent('/état');
        await userEvent.click(screen.getByRole('button', { name: 'Previous' }));
      }
      const input = await waitFor(() => {
        const field = document.getElementById(`#/properties/${suffix}`);
        expect(field).toBeInstanceOf(HTMLInputElement);
        return field as HTMLInputElement;
      });
      await userEvent.type(input, 'dummy-value');
      expect(input).toHaveValue('dummy-value');
      const finalize = await showFinalize(2);
      if (actionable) {
        await waitFor(() => expect(finalize).toBeEnabled());
        await userEvent.click(finalize);
        await waitFor(() =>
          expect(submit).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
              name: 'Preserved name',
              [key]: 'dummy-value',
            }),
          ),
        );
      } else {
        expect(finalize).toBeDisabled();
        expect(submit).not.toHaveBeenCalled();
        // The programmatic jump to Finalize can outpace the lock started by
        // the earlier Previous click.
        const previous = await waitFor(() => {
          const button = screen.getByRole('button', { name: 'Previous' });
          expect(button).toBeEnabled();
          return button;
        });
        await userEvent.click(previous);
        await waitFor(() =>
          expect(document.getElementById(`#/properties/${suffix}`)).toHaveValue(
            'dummy-value',
          ),
        );
      }
    },
  );

  it.each([
    ['literal dotted key', true, false],
    ['existing literal alias for a nested key', false, true],
    ['ordinary nested key', false, false],
  ] as const)(
    'only offers a safe required action for %s',
    async (_case, literalRequired, hasAlias) => {
      const submit = await initializeForm({
        formType: 'synthetic-dotted-path',
        params: { profileId: 'synthetic-test-profile' },
        formSchema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            'a.b': { type: 'string', title: 'Literal dotted value' },
            a: {
              type: 'object',
              properties: { b: { type: 'string', title: 'Nested value' } },
              required: literalRequired ? [] : ['b'],
            },
          },
          required: literalRequired ? ['a.b'] : [],
        },
        uiSchema: {
          type: 'SwipeLayout',
          elements: [
            {
              type: 'Group',
              elements: [{ type: 'Control', scope: '#/properties/name' }],
            },
            {
              type: 'Group',
              elements: [{ type: 'Control', scope: '#/properties/a.b' }],
            },
            {
              type: 'Group',
              elements: [
                { type: 'Control', scope: '#/properties/a/properties/b' },
              ],
            },
          ],
        },
        savedData: {
          name: 'Preserved name',
          a: literalRequired ? { b: 'Preserved nested value' } : {},
          ...(hasAlias ? { 'a.b': 'Preserved literal value' } : {}),
        },
        skipDraftSelection: true,
      } as FormInitData);
      const finalize = await showFinalize(3);
      expect(finalize).toBeDisabled();
      const action = screen.queryByRole('button', {
        name: /(?:Literal dotted|Nested) value: This field is required/i,
      });
      if (literalRequired || hasAlias) {
        expect(action).not.toBeInTheDocument();
        expect(screen.getByRole('note')).toHaveTextContent(
          literalRequired ? '/a.b' : '/a/b',
        );
        if (hasAlias)
          expect(
            screen.getByText('Preserved literal value'),
          ).toBeInTheDocument();
        await userEvent.click(finalize);
        expect(submit).not.toHaveBeenCalled();
        await userEvent.click(screen.getByRole('button', { name: 'Previous' }));
        expect(
          document.getElementById('#/properties/a/properties/b'),
        ).toHaveValue(literalRequired ? 'Preserved nested value' : '');
        return;
      }

      expect(action).toBeInTheDocument();
      await userEvent.click(action!);
      const input = await waitFor(() => {
        const field = document.getElementById('#/properties/a/properties/b');
        expect(field).toBeInstanceOf(HTMLInputElement);
        return field as HTMLInputElement;
      });
      await userEvent.type(input, 'Valid nested value');
      const ready = await showFinalize(3);
      await waitFor(() => expect(ready).toBeEnabled());
      await userEvent.click(ready);
      await waitFor(() =>
        expect(submit).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            name: 'Preserved name',
            a: { b: 'Valid nested value' },
          }),
        ),
      );
      expect(submit.mock.calls[0]?.[1]).not.toHaveProperty(['a.b']);
    },
  );

  it('keeps a reachable error keyboard-actionable alongside an unavailable field', async () => {
    const submit = await openForm({});
    await showFinalize();
    expect(screen.getByRole('note')).toHaveTextContent(
      'Patient ID (/patient_id)',
    );
    const button = screen.getByRole('button', {
      name: /Name: This field is required/i,
    });
    button.focus();
    expect(button).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    const name = await findNameInput();
    await userEvent.type(name, 'Example');
    expect(await showFinalize()).toBeDisabled();
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /Name: This field is required/i }),
      ).not.toBeInTheDocument(),
    );
    expect(submit).not.toHaveBeenCalled();
  });

  it('allows finalization after the visible error is fixed and the unavailable field is already populated', async () => {
    const submit = await openForm({ patient_id: 'dummy-id' });
    expect(await showFinalize()).toBeDisabled();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: /Name: This field is required/i }),
    );
    await userEvent.type(await findNameInput(), 'Example');
    const finalize = await showFinalize();
    await waitFor(() => expect(finalize).toBeEnabled());
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    await userEvent.click(finalize);
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ formType: 'synthetic-required-fields' }),
      expect.objectContaining({ name: 'Example', patient_id: 'dummy-id' }),
    );
    expect(
      await screen.findByText('Form submitted successfully!'),
    ).toBeInTheDocument();
  });

  it('keeps Done blocked when skipFinalize is set and a required field is absent', async () => {
    const submit = await openForm({ name: 'Example' }, { skipFinalize: true });
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Patient ID'),
    );
    expect(submit).not.toHaveBeenCalled();
    expect(
      screen.queryByRole('button', { name: 'Finalize' }),
    ).not.toBeInTheDocument();
  });
  it('submits through Done when skipFinalize is set and the form is valid', async () => {
    const submit = await openForm(
      { name: 'Example', patient_id: 'dummy-id' },
      { skipFinalize: true },
    );
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  });
});

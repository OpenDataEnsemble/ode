import { entryMode, formTitle } from './formLaunch';
const form = (id: string, schema: object) => ({
  id,
  name: id,
  description: '',
  schemaVersion: '1',
  schema,
  uiSchema: {},
});
test('guide direct creation before capturing data and keep editable questions available', () => {
  const managed = form('a', {
    title: 'Example',
    required: ['ref'],
    properties: { ref: { readOnly: true } },
  });
  expect(formTitle(managed)).toBe('Example');
  expect(entryMode(managed, [])).toBe('application');
  for (const value of [false, 0])
    expect(
      entryMode(
        form('b', {
          required: ['consent', 'ref'],
          properties: { consent: {}, ref: { readOnly: true, default: value } },
        }),
        [],
      ),
    ).toBe('open');
});
test('nested entry and explicit dual use', () => {
  const parent = form('a', {
    properties: { rows: { format: 'sub-observation', linkedForm: 'b' } },
  });
  expect(entryMode(form('b', {}), [parent])).toBe('linked');
  expect(
    entryMode(form('b', { 'x-formulus-launch': 'standalone' }), [parent]),
  ).toBe('open');
  expect(entryMode(form('b', { 'x-formulus-launch': 'child' }), [])).toBe(
    'parent',
  );
});

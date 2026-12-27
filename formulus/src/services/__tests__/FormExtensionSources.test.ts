import RNFS from 'react-native-fs';
import {
  invalidateFormExtensionSources,
  loadFormExtensionSources,
  replaceFormExtensionBundle,
  readStableFormBundle,
  retainFormBundleModules,
  selectFormExtensionSources,
} from '../FormExtensionSources';

jest.mock('react-native-fs', () => ({
  exists: jest.fn(),
  readDir: jest.fn(),
  readFile: jest.fn(),
}));

beforeEach(() => {
  jest.resetAllMocks();
  invalidateFormExtensionSources();
  jest
    .mocked(RNFS.exists)
    .mockImplementation(
      async path =>
        path.endsWith('/question_types') || path.endsWith('/renderer.js'),
    );
  jest
    .mocked(RNFS.readDir)
    .mockImplementation(
      async path =>
        [
          { name: 'example', path: `${path}/example`, isDirectory: () => true },
        ] as Awaited<ReturnType<typeof RNFS.readDir>>,
    );
});

it('protects delayed legacy module imports until the owning form closes', async () => {
  const release = await readStableFormBundle(async version =>
    retainFormBundleModules(version),
  );
  const install = jest.fn(async () => {});
  try {
    expect(release).toBeDefined();
    await expect(replaceFormExtensionBundle(install)).rejects.toThrow(
      'Close forms',
    );
    expect(install).not.toHaveBeenCalled();
  } finally {
    release?.();
  }
  release?.();
  await replaceFormExtensionBundle(install);
  expect(install).toHaveBeenCalledTimes(1);
});

it('shares reads and invalidates them after an installed bundle changes', async () => {
  jest.mocked(RNFS.readFile).mockResolvedValue('first');
  const [first, second] = await Promise.all([
    loadFormExtensionSources('/a/app', '/a/forms'),
    loadFormExtensionSources('/a/app', '/a/forms'),
  ]);
  expect(first).toBe(second);
  expect(first.custom_types.example.source).toBe('first');
  expect(RNFS.readFile).toHaveBeenCalledTimes(1);
  await replaceFormExtensionBundle(async () => {
    jest.mocked(RNFS.readFile).mockResolvedValue('second');
  });
  expect(
    (await loadFormExtensionSources('/a/app', '/a/forms')).custom_types.example
      .source,
  ).toBe('second');
  expect(RNFS.readFile).toHaveBeenCalledTimes(2);
});

it('retries the manifest after a read races a replacement', async () => {
  let complete!: (source: string) => void;
  let reading!: () => void;
  const started = new Promise<void>(resolve => {
    reading = resolve;
  });
  jest.mocked(RNFS.readFile).mockImplementationOnce(() => {
    reading();
    return new Promise(resolve => {
      complete = resolve;
    });
  });
  const initial = loadFormExtensionSources('/a/app', '/a/forms');
  await started;
  await replaceFormExtensionBundle(async () => {
    jest.mocked(RNFS.readFile).mockResolvedValue('new');
    complete('old');
  });
  expect((await initial).custom_types.example.source).toBe('new');
});

it('does not share sources across profile paths', async () => {
  jest.mocked(RNFS.readFile).mockImplementation(async path => path);
  const first = await loadFormExtensionSources('/a/app', '/a/forms');
  const other = await loadFormExtensionSources('/b/app', '/b/forms');
  expect(first.custom_types.example.source).toContain('/a/');
  expect(other.custom_types.example.source).toContain('/b/');
});

const manifest = {
  custom_types: {
    main: { source: 'm' },
    child: { source: 'c' },
    unused: { source: 'u' },
  },
  validators: { selected: { source: 's' }, unused: { source: 'u' } },
};

it('includes formats in definitions and linked forms and validators from UI options', () => {
  expect(
    selectFormExtensionSources(
      manifest,
      {
        definitions: { main: { format: 'main' } },
        properties: { child: { linkedForm: 'child' } },
      },
      { elements: [{ options: { customValidators: [{ name: 'selected' }] } }] },
      { child: { schema: { format: 'child' }, uiSchema: {} } },
      undefined,
    ),
  ).toEqual({
    custom_types: { main: { source: 'm' }, child: { source: 'c' } },
    validators: { selected: { source: 's' } },
  });
});

it.each([{ linkedForm: 'missing' }, { $ref: 'other.json' }])(
  'keeps all sources for an unresolved dependency',
  schema =>
    expect(
      selectFormExtensionSources(manifest, schema, {}, undefined, undefined),
    ).toBe(manifest),
);

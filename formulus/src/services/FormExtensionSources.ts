import RNFS from 'react-native-fs';
import type { FormInitData } from '../webview/FormulusInterfaceDefinition';

type Manifest = NonNullable<FormInitData['customQuestionTypes']>;
type Sources = Manifest['custom_types'];

async function scan(roots: string[], filenames: string[]): Promise<Sources> {
  const sources: Sources = Object.create(null);
  for (const root of roots) {
    if (!(await RNFS.exists(root))) continue;
    for (const folder of await RNFS.readDir(root)) {
      if (!folder.isDirectory() || sources[folder.name]) continue;
      for (const filename of filenames) {
        const path = `${folder.path}/${filename}`;
        if (!(await RNFS.exists(path))) continue;
        sources[folder.name] = { source: await RNFS.readFile(path, 'utf8') };
        break;
      }
    }
  }
  return sources;
}

let cached: { key: string; source: Promise<Manifest> } | undefined;
let generation = 0;
let installing: Promise<void> | undefined;
let liveModuleReaders = 0;

export function invalidateFormExtensionSources(): void {
  generation += 1;
  cached = undefined;
}

export async function replaceFormExtensionBundle(
  install: () => Promise<void>,
): Promise<void> {
  while (installing) await installing;
  if (liveModuleReaders > 0) {
    throw new Error(
      'Close forms using bundle modules before updating the app bundle.',
    );
  }
  invalidateFormExtensionSources();
  let release!: () => void;
  installing = new Promise(resolve => {
    release = resolve;
  });
  try {
    await install();
  } finally {
    invalidateFormExtensionSources();
    installing = undefined;
    release();
  }
}

export function isCurrentFormBundleGeneration(version: number): boolean {
  return version === generation && !installing;
}

/** Legacy file URLs are resolved in the WebView, possibly after draft selection. */
export function retainFormBundleModules(
  version: number,
): (() => void) | undefined {
  if (!isCurrentFormBundleGeneration(version)) return;
  liveModuleReaders += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    liveModuleReaders -= 1;
  };
}

/** Retry the whole read if the live bundle changes, including on transient read errors. */
export async function readStableFormBundle<T>(
  read: (version: number) => Promise<T>,
): Promise<T> {
  for (;;) {
    while (installing) await installing;
    const version = generation;
    try {
      const result = await read(version);
      if (isCurrentFormBundleGeneration(version)) return result;
    } catch (error) {
      if (isCurrentFormBundleGeneration(version)) throw error;
    }
  }
}

export async function loadFormExtensionSources(
  appPath: string,
  formsPath: string,
): Promise<Manifest> {
  while (installing) await installing;
  const version = generation;
  const key = JSON.stringify([appPath, formsPath]);
  if (cached?.key !== key) {
    const roots = [appPath, `${appPath}/forms`, formsPath];
    const source = Promise.all([
      scan(
        roots.map(root => `${root}/question_types`),
        ['renderer.js', 'index.js'],
      ),
      scan(
        roots.map(root => `${root}/validators`),
        ['index.js'],
      ),
    ]).then(([custom_types, validators]) => ({ custom_types, validators }));
    cached = { key, source };
  }
  const entry = cached;
  try {
    const result = await entry.source;
    if (version === generation) return result;
  } catch (error) {
    if (cached === entry) cached = undefined;
    if (version === generation) throw error;
  }
  return loadFormExtensionSources(appPath, formsPath);
}

export function selectFormExtensionSources(
  manifest: Manifest,
  schema: unknown,
  uiSchema: unknown,
  linked: FormInitData['linkedFormSpecs'],
  extensions: FormInitData['extensions'],
): Manifest | undefined {
  const formats = new Set<string>();
  const validators = new Set<string>();
  const visited = new Set<unknown>();
  let uncertain = [
    extensions?.definitions,
    extensions?.functions,
    extensions?.renderers,
  ].some(entries => entries && Object.keys(entries).length > 0);

  function visit(node: unknown): void {
    if (!node || typeof node !== 'object' || visited.has(node)) return;
    visited.add(node);
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const object = node as Record<string, unknown>;
    if (typeof object.format === 'string') formats.add(object.format);
    if (typeof object.$ref === 'string' && !object.$ref.startsWith('#/'))
      uncertain = true;
    if (object.$dynamicRef !== undefined || object.$recursiveRef !== undefined)
      uncertain = true;
    if (typeof object.linkedForm === 'string') {
      const child = linked?.[object.linkedForm.trim()];
      if (child) visit(child);
      else uncertain = true;
    }
    if (Array.isArray(object.customValidators)) {
      for (const ref of object.customValidators) {
        if (ref && typeof ref.name === 'string') validators.add(ref.name);
        else uncertain = true;
      }
    }
    Object.values(object).forEach(visit);
  }

  visit(schema);
  visit(uiSchema);
  const selected = uncertain
    ? manifest
    : {
        custom_types: Object.fromEntries(
          Object.entries(manifest.custom_types).filter(([name]) =>
            formats.has(name),
          ),
        ),
        validators: Object.fromEntries(
          Object.entries(manifest.validators ?? {}).filter(([name]) =>
            validators.has(name),
          ),
        ),
      };
  return Object.keys(selected.custom_types).length ||
    Object.keys(selected.validators ?? {}).length
    ? selected
    : undefined;
}

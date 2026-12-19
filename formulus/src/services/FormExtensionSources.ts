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

export function invalidateFormExtensionSources(): void {
  generation += 1;
  cached = undefined;
}

export async function replaceFormExtensionBundle(
  install: () => Promise<void>,
): Promise<void> {
  while (installing) await installing;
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

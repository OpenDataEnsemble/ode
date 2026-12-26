import RNFS from 'react-native-fs';
import type { StyleSpecification } from '@maplibre/maplibre-react-native';
import AppConfigService from '../services/AppConfigService';
import { profileCacheRootFor, profileRootFor } from '../profiles/ProfilePaths';
import { getActiveProfile } from '../profiles/ProfileRuntime';
import { profileActivity } from '../profiles/ProfileActivity';
import { logger } from '../diagnostics/logger';
import {
  BUNDLED_TILE_EXTENSIONS,
  basemapProbeUrl,
  isMapStyle,
  OSM_USER_AGENT,
  resolveBasemap,
  resolveBundledStyle,
  type Basemap,
  type BundledTileFile,
} from './basemap';

/** Folder inside the app bundle that holds offline map files. */
export const BUNDLE_MAPS_DIR = 'app/maps';

async function listBundledTileFiles(
  mapsDir: string,
): Promise<BundledTileFile[]> {
  try {
    if (!(await RNFS.exists(mapsDir))) {
      return [];
    }
    const entries = await RNFS.readDir(mapsDir);
    return entries
      .filter(
        entry =>
          entry.isFile() &&
          BUNDLED_TILE_EXTENSIONS.some(ext =>
            entry.name.toLowerCase().endsWith(ext),
          ),
      )
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(entry => ({ name: entry.name, path: entry.path }));
  } catch (error) {
    logger.warn(
      'map',
      error instanceof Error ? error.message : 'Could not list bundled maps',
    );
    return [];
  }
}

async function readBundledStyle(mapsDir: string) {
  const stylePath = `${mapsDir}/style.json`;
  try {
    if (!(await RNFS.exists(stylePath))) {
      return null;
    }
    const raw = await RNFS.readFile(stylePath, 'utf8');
    const style = resolveBundledStyle(raw, mapsDir);
    if (!style) {
      logger.warn('map', 'maps/style.json is not a MapLibre v8 style');
    }
    return style;
  } catch (error) {
    logger.warn(
      'map',
      error instanceof Error ? error.message : 'Could not read maps/style.json',
    );
    return null;
  }
}

/** Never let a dead or captive network hold up the map. */
const NETWORK_TIMEOUT_MS = 4000;
const STYLE_CACHE_FILE = 'maps/remote-style.json';

async function fetchWithTimeout(
  url: string,
  signal?: AbortSignal,
): Promise<Response | null> {
  const controller = new AbortController();
  if (signal?.aborted) return null;
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: /tile\.openstreetmap\.org/i.test(url)
        ? { 'User-Agent': OSM_USER_AGENT }
        : undefined,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

async function readCachedStyle(
  path: string,
  styleUrl: string,
): Promise<StyleSpecification | null> {
  try {
    if (!(await RNFS.exists(path))) return null;
    const cached = JSON.parse(await RNFS.readFile(path, 'utf8'));
    return cached?.url === styleUrl && isMapStyle(cached.style)
      ? (cached.style as StyleSpecification)
      : null;
  } catch {
    return null;
  }
}

async function cacheStyle(
  path: string,
  styleUrl: string,
  style: StyleSpecification,
) {
  try {
    const dir = path.slice(0, path.lastIndexOf('/'));
    if (!(await RNFS.exists(dir))) await RNFS.mkdir(dir);
    await RNFS.writeFile(
      path,
      JSON.stringify({ url: styleUrl, style }),
      'utf8',
    );
  } catch (error) {
    logger.warn(
      'map',
      error instanceof Error ? error.message : 'Could not cache map style',
    );
  }
}

async function mapsConfig() {
  const appConfig = AppConfigService.getInstance();
  await appConfig.loadConfig();
  return appConfig.getConfig()?.maps;
}

/**
 * Resolve the basemap from what is on the device only: app.config.json `maps`,
 * offline map files in the bundle's `maps/` folder, and a configured style URL
 * as cached by an earlier online visit. Never touches the network.
 */
export async function loadBasemap(): Promise<Basemap> {
  return profileActivity.run('Load map files', async () => {
    const profileId = getActiveProfile().id;
    const config = await mapsConfig();
    const mapsDir = profileRootFor(profileId) + '/' + BUNDLE_MAPS_DIR;
    const cache = profileCacheRootFor(profileId) + '/' + STYLE_CACHE_FILE;
    const [bundledFiles, bundledStyle, remoteStyle] = await Promise.all([
      listBundledTileFiles(mapsDir),
      readBundledStyle(mapsDir),
      config?.styleUrl ? readCachedStyle(cache, config.styleUrl) : null,
    ]);
    return resolveBasemap({ config, bundledFiles, bundledStyle, remoteStyle });
  });
}

export async function checkBasemapOnline(signal?: AbortSignal) {
  const profileId = getActiveProfile().id;
  const cache = profileCacheRootFor(profileId) + '/' + STYLE_CACHE_FILE;
  const current = () => !signal?.aborted && getActiveProfile().id === profileId;
  const unavailable = { online: false, styleUpdated: false };
  const config = await mapsConfig();
  if (!current()) return unavailable;
  const response = await fetchWithTimeout(basemapProbeUrl(config), signal);
  if (!response?.ok || !current()) return unavailable;
  const url = config?.styleUrl;
  if (!url) return { online: true, styleUpdated: false };
  const style: unknown = await response.json();
  if (!current() || !isMapStyle(style)) return unavailable;
  // Only guard disk access. Slow network requests mustn't block a profile switch.
  return profileActivity.run('Cache map style', async () => {
    if (!current()) return unavailable;
    const previous = await readCachedStyle(cache, url);
    if (!current()) return unavailable;
    const styleUpdated = JSON.stringify(previous) !== JSON.stringify(style);
    if (styleUpdated) await cacheStyle(cache, url, style);
    return { online: true, styleUpdated };
  });
}

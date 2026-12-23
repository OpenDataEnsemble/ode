import type { AppSettings } from '../types/domain';
import { simulatedPixelRatio } from './devicePixelRatioStub';

/** Resolve against the Desktop shell, never the workspace app's asset base. */
export function desktopScript(file: string): string {
  const base = new URL(import.meta.env.BASE_URL, window.location.href);
  const src = new URL(file, base).href.replace(/"/g, '&quot;');
  return `<script src="${src}"></script>`;
}

export function buildProfileStorageInjection(
  settings: AppSettings,
  ratio = 1,
  customApp = false,
): string {
  const profileId = settings.activeProfileId;
  const deletedProfileIds = settings.deletedProfileIds ?? [];
  if (
    typeof profileId !== 'string' ||
    !/^[a-zA-Z0-9_-]+$/.test(profileId) ||
    !settings.profiles.some(p => p.id === profileId) ||
    deletedProfileIds.includes(profileId)
  ) {
    throw new Error('No valid active profile for browser storage');
  }
  const json = JSON.stringify({
    profileId,
    deletedProfileIds,
    devicePixelRatio: simulatedPixelRatio(ratio),
    customApp,
  }).replace(/</g, '\\u003c');
  return `<script id="ode-desktop-config" type="application/json">${json}</script>`;
}

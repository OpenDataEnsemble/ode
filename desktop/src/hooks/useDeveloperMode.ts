import {
  openSessionFolderDialog,
  SESSION_FOLDER_DIALOG_KEYS,
} from '../lib/sessionFolderDialog';
import { useCallback } from 'react';
import { tauriClient } from '../lib/tauriClient';
import {
  selectActiveProfileState,
  useCustodianStore,
} from '../store/useCustodianStore';

/**
 * Shared Workbench developer mode: profile settings, mirror refresh, and generation counter.
 */
export function useDeveloperMode(sandboxed = false) {
  const activeProfile = useCustodianStore(selectActiveProfileState);
  const upsertProfileRemote = useCustodianStore(s => s.upsertProfileRemote);
  const devMirrorGeneration = useCustodianStore(s => s.devMirrorGeneration);
  const devBusy = useCustodianStore(s => s.devBusy);
  const devError = useCustodianStore(s => s.devError);
  const refreshDevMirror = useCustodianStore(s => s.refreshDevMirror);
  const setDevError = useCustodianStore(s => s.setDevError);

  const developerMode = Boolean(activeProfile?.customAppDeveloperMode);
  const localFolder = (activeProfile?.customAppLocalFolder ?? '').trim();

  const persistProfilePatch = useCallback(
    async (
      patch: Partial<{
        customAppDeveloperMode: boolean | null;
        customAppLocalFolder: string | null;
      }>,
    ) => {
      if (!activeProfile) {
        return;
      }
      await upsertProfileRemote({ ...activeProfile, ...patch });
    },
    [activeProfile, upsertProfileRemote],
  );

  const setDeveloperMode = useCallback(
    async (enabled: boolean) => {
      if (!activeProfile || developerMode === enabled) {
        return;
      }
      await persistProfilePatch({ customAppDeveloperMode: enabled });
      if (!enabled) {
        setDevError(null);
      }
    },
    [activeProfile, developerMode, persistProfilePatch, setDevError],
  );

  const pickLocalFolder = useCallback(async () => {
    try {
      const selected = sandboxed
        ? await tauriClient.choosePreviewFolder()
        : await openSessionFolderDialog({
            key: SESSION_FOLDER_DIALOG_KEYS.developerLocalApp,
            title: 'Select local custom app folder',
          });
      if (!selected) return;
      if (developerMode && selected === localFolder) {
        await refreshDevMirror();
        return;
      }
      setDevError(null);
      await persistProfilePatch({
        customAppLocalFolder: selected,
        customAppDeveloperMode: true,
      });
    } catch (error) {
      setDevError(error instanceof Error ? error.message : String(error));
    }
  }, [
    sandboxed,
    developerMode,
    localFolder,
    refreshDevMirror,
    persistProfilePatch,
    setDevError,
  ]);

  const refreshDevApp = useCallback(async () => {
    return refreshDevMirror();
  }, [refreshDevMirror]);

  return {
    activeProfile,
    developerMode,
    localFolder,
    devMirrorGeneration,
    devBusy,
    devError,
    setDeveloperMode,
    pickLocalFolder,
    refreshDevApp,
  };
}

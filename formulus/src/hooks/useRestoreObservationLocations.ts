import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SyncService } from '../services/SyncService';

export function useRestoreObservationLocations(
  active: boolean,
  refresh: () => void,
) {
  const { t } = useTranslation();
  const job = useRef<AbortController | null>(null);
  const visible = useRef(active);
  const [checked, setChecked] = useState<number | null>(null);
  useEffect(() => {
    visible.current = active;
    return () => {
      visible.current = false;
      job.current?.abort();
    };
  }, [active]);
  const restore = useCallback(async () => {
    if (job.current || !visible.current) return;
    const controller = new AbortController();
    job.current = controller;
    setChecked(0);
    try {
      const total = await SyncService.getInstance().restoreObservationLocations(
        controller.signal,
        setChecked,
      );
      if (!controller.signal.aborted) {
        Alert.alert(
          t('observations.map.restore'),
          total
            ? t('observations.map.restored', { total })
            : t('observations.map.noneRestored'),
        );
      }
    } catch {
      if (!controller.signal.aborted)
        Alert.alert(
          t('observations.map.restore'),
          t('observations.map.restoreFailed'),
        );
    } finally {
      job.current = null;
      setChecked(null);
      // Completed pages remain repaired even when a later page is cancelled.
      if (visible.current) refresh();
    }
  }, [refresh, t]);
  const confirmRestore = () => {
    if (job.current) return;
    Alert.alert(
      t('observations.map.restore'),
      t('observations.map.restoreHint'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('observations.map.restore'), onPress: () => void restore() },
      ],
    );
  };
  return { checked, confirmRestore, cancel: () => job.current?.abort() };
}

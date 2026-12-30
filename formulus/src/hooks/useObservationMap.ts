import { useCallback, useEffect, useState } from 'react';
import { FormService } from '../services/FormService';
import { logger } from '../diagnostics/logger';
import type { SyncStatus } from '../components/common/SyncStatusButtons';
import type { ObservationMapResult } from '../database/observationMapQuery';
import type { Basemap } from '../maps/basemap';
import { checkBasemapOnline, loadBasemap } from '../maps/BasemapService';

const EMPTY: ObservationMapResult = {
  points: [],
  total: 0,
  withoutLocation: 0,
  missingSynced: 0,
  truncated: false,
};

type Filters = {
  formType: string | null;
  syncStatus: SyncStatus;
  search: string;
};
type Snapshot = {
  key: string;
  result: ObservationMapResult;
  error: string | null;
};

export function useObservationMap(
  enabled: boolean,
  { formType, syncStatus, search }: Filters,
) {
  const key = JSON.stringify([formType, syncStatus, search]);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [basemap, setBasemap] = useState<Basemap | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [backgroundFailed, setBackgroundFailed] = useState(false);
  const [slow, setSlow] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const slowTimer = setTimeout(() => setSlow(true), 500);
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(
      async () => {
        try {
          const service = await FormService.getInstance();
          if (signal.aborted) return;
          const result = await service.listObservationMapPoints({
            formType,
            syncStatus,
            search,
            signal,
          });
          if (!signal.aborted) setSnapshot({ key, result, error: null });
        } catch (err) {
          if (signal.aborted) return;
          const message =
            err instanceof Error ? err.message : 'Map query failed';
          logger.error('observations', message, {
            screen: 'Observations',
            success: false,
          });
          setSnapshot({ key, result: EMPTY, error: message });
        } finally {
          clearTimeout(slowTimer);
          if (!signal.aborted) setSlow(false);
        }
      },
      search.trim() ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      clearTimeout(slowTimer);
      setSlow(false);
      controller.abort();
    };
  }, [enabled, key, formType, syncStatus, search, reload]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      try {
        const local = await loadBasemap();
        if (signal.aborted) return;
        setOnline(null);
        setBasemap(local);
        setBackgroundFailed(false);
        if (local.usesBundledStyle) return;
      } catch {
        if (!signal.aborted) setBackgroundFailed(true);
        return;
      }
      try {
        const check = await checkBasemapOnline(signal);
        if (signal.aborted) return;
        setOnline(check.online);
        if (check.styleUpdated) {
          const updated = await loadBasemap();
          if (!signal.aborted) setBasemap(updated);
        }
      } catch {
        if (!signal.aborted) setOnline(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [enabled, reload]);

  const refresh = useCallback(() => {
    setSnapshot(old => (old?.error ? null : old));
    setBackgroundFailed(false);
    setReload(n => n + 1);
  }, []);
  // Hide previous results immediately, including the search debounce window.
  const current = enabled && snapshot?.key === key ? snapshot : null;
  return {
    ...(current?.result ?? EMPTY),
    basemap,
    online,
    loading: !current,
    refreshing: !!current && slow,
    error: backgroundFailed || Boolean(current?.error),
    refresh,
  };
}

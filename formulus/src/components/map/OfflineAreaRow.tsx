import React from 'react';
import {
  Pressable,
  Text,
  View,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import Icon from '@react-native-vector-icons/material-design-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../contexts/AppThemeContext';
import {
  odeBorderWidth,
  odeRadius,
  odeSpacing,
  odeTypography,
} from '../../theme/odeDesign';
import { padBounds, type Basemap } from '../../maps/basemap';
import {
  OFFLINE_PACK_TILE_LIMIT,
  estimateAreaTiles,
  type OfflineArea,
} from '../../maps/OfflineMapsService';
import type { OfflinePackStatus } from '@maplibre/maplibre-react-native';

type Bounds = [number, number, number, number];
/** Margin around the observations so the edge of the work area stays usable. */
const OBSERVATION_AREA_PADDING_KM = 1;
/** Rough average tile size, for the estimate shown before a download. */
const ESTIMATED_BYTES_PER_TILE = 18 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isComplete(status: OfflinePackStatus | null): boolean {
  return status?.state === 'complete';
}

export function DownloadOption({
  kind,
  icon,
  label,
  rawBounds,
  basemap,
  busyId,
  startDownload,
}: {
  kind: 'observations' | 'view';
  icon: React.ComponentProps<typeof Icon>['name'];
  label: string;
  rawBounds: Bounds | null;
  busyId: string | null;
  basemap: Basemap;
  startDownload: (
    kind: 'observations' | 'view',
    bounds: Bounds,
  ) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { themeColors } = useAppTheme();
  const { primary, onSurface } = themeColors;
  if (!rawBounds) return null;
  const bounds =
    kind === 'observations'
      ? padBounds(rawBounds, OBSERVATION_AREA_PADDING_KM)
      : rawBounds;
  const tiles = estimateAreaTiles(bounds, basemap.offlineMaxZoom);
  const tooLarge = tiles > OFFLINE_PACK_TILE_LIMIT;
  const disabled = tooLarge || busyId != null;
  return (
    <Pressable
      disabled={disabled}
      onPress={() => void startDownload(kind, bounds)}
      style={[
        styles.option,
        {
          borderColor: themeColors.divider,
          opacity: disabled ? 0.55 : 1,
        },
      ]}
      accessibilityRole="button">
      <Icon name={icon} size={24} color={primary} />
      <View style={styles.optionText}>
        <Text style={[styles.rowTitle, { color: onSurface }]}>{label}</Text>
        <Text style={[styles.meta, { color: onSurface }]}>
          {tooLarge
            ? t('offlineMaps.tooLarge')
            : t('offlineMaps.estimate', {
                size: formatBytes(tiles * ESTIMATED_BYTES_PER_TILE),
              })}
        </Text>
      </View>
      {busyId === kind ? (
        <ActivityIndicator color={primary} />
      ) : (
        <Icon name="download" size={22} color={onSurface} />
      )}
    </Pressable>
  );
}

export function OfflineAreaRow({
  area,
  canResume,
  busy,
  resumeArea,
  removeArea,
}: {
  area: OfflineArea;
  canResume: boolean;
  busy: boolean;
  resumeArea: (id: string) => Promise<void>;
  removeArea: (id: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { themeColors } = useAppTheme();
  const { primary, onSurface } = themeColors;
  const status = area.status;
  const done = isComplete(status);
  const pct = Math.floor(status?.percentage ?? 0);
  const active = status?.state === 'active';
  return (
    <View style={[styles.row, { borderBottomColor: themeColors.divider }]}>
      <Icon
        name={done ? 'map-check-outline' : 'map-clock-outline'}
        size={22}
        color={done ? primary : onSurface}
      />
      <View style={styles.optionText}>
        <Text style={[styles.rowTitle, { color: onSurface }]} numberOfLines={1}>
          {area.metadata.name}
        </Text>
        <Text style={[styles.meta, { color: onSurface }]}>
          {done
            ? t('offlineMaps.ready', {
                size: formatBytes(status?.completedResourceSize ?? 0),
              })
            : active
              ? t('offlineMaps.downloading', { percent: pct })
              : t('offlineMaps.paused', { percent: pct })}
        </Text>
        {!done ? (
          <View
            style={[
              styles.progressTrack,
              { backgroundColor: themeColors.divider },
            ]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.min(100, pct)}%`,
                  backgroundColor: primary,
                },
              ]}
            />
          </View>
        ) : null}
      </View>
      {!done && !active && canResume ? (
        <Pressable
          onPress={() => void resumeArea(area.id)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('offlineMaps.resume')}>
          <Icon name="play-circle-outline" size={24} color={primary} />
        </Pressable>
      ) : null}
      {busy ? (
        <ActivityIndicator color={primary} />
      ) : (
        <Pressable
          onPress={() => void removeArea(area.id)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('common.delete')}>
          <Icon
            name="trash-can-outline"
            size={22}
            color={themeColors.error as string}
          />
        </Pressable>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: odeSpacing.sm,
    padding: odeSpacing.sm,
    borderRadius: odeRadius.inner,
    borderWidth: odeBorderWidth.hairline,
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: odeSpacing.sm,
    paddingVertical: odeSpacing.sm,
    borderBottomWidth: odeBorderWidth.hairline,
  },
  rowTitle: {
    fontSize: odeTypography.bodySm,
    fontWeight: '600',
  },
  meta: {
    fontSize: odeTypography.caption,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: 4,
  },
  progressFill: {
    height: 4,
  },
});

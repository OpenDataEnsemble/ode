import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Linking,
  type NativeSyntheticEvent,
} from 'react-native';
import {
  TransformRequestManager,
  Camera,
  GeoJSONSource,
  Images,
  Layer,
  Map,
  Marker,
  type FilterSpecification,
  type CameraRef,
  type GeoJSONSourceRef,
  type PressEventWithFeatures,
} from '@maplibre/maplibre-react-native';
import Icon from '@react-native-vector-icons/material-design-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../contexts/AppThemeContext';
import colors from '../../theme/colors';
import { odeSpacing, odeTypography, odeRadius } from '../../theme/odeDesign';
import {
  framingPoints,
  type ObservationMapPoint,
} from '../../database/observationMapQuery';
import {
  clusterBadgeExpression,
  colorsByFormType,
  toFeatureCollection,
  CLUSTER_MAX_ZOOM,
  CLUSTER_RADIUS_PX,
  PENDING_OUTLINE,
  observationCameraView,
  PICKER_ZOOM,
} from '../../maps/observationClusters';
import { CLUSTER_BADGE_IMAGES } from '../../maps/clusterBadgeImages';
import {
  OSM_ATTRIBUTION,
  OSM_USER_AGENT,
  type Basemap,
} from '../../maps/basemap';
import { listOfflineAreas } from '../../maps/OfflineMapsService';
import { MapLegend } from './MapLegend';
import { ObservationMapCard } from './ObservationMapCard';
import {
  ObservationClusterList,
  type ClusterSelection,
} from './ObservationClusterList';

TransformRequestManager.addHeader({
  id: 'formulus-osm',
  match: '^https://tile[.]openstreetmap[.]org/',
  name: 'User-Agent',
  value: OSM_USER_AGENT,
});

type Bounds = [number, number, number, number];

type Props = {
  points: ObservationMapPoint[];
  basemap: Basemap;
  formNames: Record<string, string>;
  /** Shown over the map when its background cannot load from the network. */
  offlineNotice: string | null;
  onOpenObservation: (observationId: string) => void;
  onOpenOfflineMaps: (viewBounds: Bounds | null) => void;
};

const FIT_PADDING = { top: 72, right: 48, bottom: 72, left: 48 };

const POINT_FILTER: FilterSpecification = ['!', ['has', 'point_count']];
const CLUSTER_FILTER: FilterSpecification = ['has', 'point_count'];

const ObservationMap: React.FC<Props> = ({
  points,
  basemap,
  formNames,
  offlineNotice,
  onOpenObservation,
  onOpenOfflineMaps,
}) => {
  const { t } = useTranslation();
  const { themeColors, resolvedMode } = useAppTheme();
  const isDark = resolvedMode === 'dark';
  const cameraRef = useRef<CameraRef>(null);
  const sourceRef = useRef<GeoJSONSourceRef>(null);
  const viewBounds = useRef<Bounds | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [clusterList, setClusterList] = useState<ClusterSelection | null>(null);
  const loadPage = useCallback(
    async (id: number, limit: number, offset: number) => {
      const source = sourceRef.current;
      if (!source) throw new Error('Map unavailable');
      const leaves = await source.getClusterLeaves(id, limit, offset);
      return leaves.map(leaf => String(leaf.properties?.observationId));
    },
    [],
  );
  const [legendOpen, setLegendOpen] = useState(false);
  const [hasSavedAreas, setHasSavedAreas] = useState(false);

  // Keep access to previously saved packs even after the provider changes.
  useEffect(() => {
    if (basemap.downloadStyle) return;
    let active = true;
    void listOfflineAreas()
      .then(areas => {
        if (active) setHasSavedAreas(areas.length > 0);
      })
      .catch(() => {
        if (active) setHasSavedAreas(false);
      });
    return () => {
      active = false;
    };
  }, [basemap]);

  const formColors = useMemo(
    () =>
      colorsByFormType([
        ...Object.keys(formNames),
        ...points.map(p => p.formType),
      ]),
    [formNames, points],
  );
  const featureCollection = useMemo(
    () => toFeatureCollection(points, formColors),
    [points, formColors],
  );
  const pointsById = useMemo(() => {
    const byId = new globalThis.Map<string, ObservationMapPoint>();
    for (const p of points) byId.set(p.observationId, p);
    return byId;
  }, [points]);
  const initialView = useMemo(
    () => observationCameraView(framingPoints(points)),
    [points],
  );

  const frame = useCallback(
    (view: ReturnType<typeof observationCameraView>, duration: number) => {
      if (view?.bounds) {
        cameraRef.current?.fitBounds(view.bounds, {
          padding: FIT_PADDING,
          duration,
        });
      } else if (view) {
        cameraRef.current?.easeTo({
          center: view.center,
          zoom: view.zoom,
          duration,
        });
      }
    },
    [],
  );
  useEffect(() => {
    frame(initialView, 0);
  }, [initialView, frame]);

  const onSourcePress = useCallback(
    async (event: NativeSyntheticEvent<PressEventWithFeatures>) => {
      event.stopPropagation();
      setLegendOpen(false);
      setSelectedId(null);
      const features = event.nativeEvent.features ?? [];
      const cluster = features.find(f => f.properties?.cluster);
      if (cluster && cluster.geometry.type === 'Point') {
        const clusterId = Number(cluster.properties?.cluster_id);
        const count = Number(cluster.properties?.point_count);
        const [longitude, latitude] = cluster.geometry.coordinates;
        try {
          const zoom =
            await sourceRef.current?.getClusterExpansionZoom(clusterId);
          if (zoom == null || zoom > PICKER_ZOOM) {
            setClusterList({ id: clusterId, count });
            return;
          }
          cameraRef.current?.easeTo({
            center: [longitude, latitude],
            zoom,
            duration: 350,
          });
        } catch {
          setClusterList({ id: clusterId, count });
        }
        return;
      }
      const ids = [
        ...new Set(
          features
            .map(f => f.properties?.observationId)
            .filter((id): id is string => typeof id === 'string'),
        ),
      ];
      if (ids.length > 1) setClusterList({ ids, count: ids.length });
      else if (ids.length) setSelectedId(ids[0]);
    },
    [],
  );

  const onRecenter = useCallback(() => {
    setLegendOpen(false);
    frame(observationCameraView(points), 400);
  }, [points, frame]);

  const selected = selectedId ? pointsById.get(selectedId) : undefined;
  const surface = themeColors.surface as string;
  const onSurface = themeColors.onSurface as string;
  const strongText = isDark
    ? (colors.neutral.white as string)
    : (colors.neutral[900] as string);
  const primary = themeColors.primary as string;

  const visibleForms = useMemo(
    () => new Set(points.map(p => p.formType)),
    [points],
  );
  const legendEntries = Object.entries(formColors).filter(([type]) =>
    visibleForms.has(type),
  );

  const initialViewState = initialView?.bounds
    ? { bounds: initialView.bounds, padding: FIT_PADDING }
    : (initialView ?? { center: [0, 15] as [number, number], zoom: 1.5 });

  return (
    <View style={styles.container}>
      <Map
        style={styles.map}
        mapStyle={basemap.mapStyle}
        logo={false}
        attribution
        attributionPosition={{ bottom: 8, left: 8 }}
        compass
        compassHiddenFacingNorth
        scaleBar
        scaleBarPosition={{ bottom: 8, right: 8 }}
        touchPitch={false}
        onRegionDidChange={event => {
          setLegendOpen(false);
          viewBounds.current = event.nativeEvent.bounds as Bounds;
        }}
        onPress={() => {
          setLegendOpen(false);
          setSelectedId(null);
        }}>
        <Camera
          ref={cameraRef}
          initialViewState={initialViewState}
          maxZoom={CLUSTER_MAX_ZOOM}
        />
        <Images images={CLUSTER_BADGE_IMAGES} />
        <GeoJSONSource
          ref={sourceRef}
          id="observation-points"
          data={featureCollection}
          cluster
          clusterRadius={CLUSTER_RADIUS_PX}
          maxzoom={CLUSTER_MAX_ZOOM + 1}
          clusterMaxZoom={CLUSTER_MAX_ZOOM}
          onPress={onSourcePress}
          hitbox={{ top: 12, right: 12, bottom: 12, left: 12 }}>
          <Layer
            id="observation-clusters"
            type="circle"
            filter={CLUSTER_FILTER}
            paint={{
              'circle-color': primary,
              'circle-radius': [
                'step',
                ['get', 'point_count'],
                17,
                10,
                20,
                100,
                24,
                1000,
                28,
              ],
              'circle-stroke-width': 3,
              'circle-stroke-color': 'rgba(255,255,255,0.9)',
            }}
          />
          <Layer
            id="observation-cluster-counts"
            type="symbol"
            filter={CLUSTER_FILTER}
            layout={{
              'icon-image': clusterBadgeExpression(),
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            }}
          />
          <Layer
            id="observation-point-halo"
            type="circle"
            filter={POINT_FILTER}
            paint={{
              'circle-radius': 11,
              'circle-color': '#ffffff',
              'circle-opacity': 0.9,
            }}
          />
          <Layer
            id="observation-point"
            type="circle"
            filter={POINT_FILTER}
            paint={{
              'circle-radius': 8,
              'circle-color': ['get', 'color'],
              'circle-stroke-width': ['case', ['get', 'synced'], 0, 2.5],
              'circle-stroke-color': PENDING_OUTLINE,
            }}
          />
        </GeoJSONSource>
        {selected ? (
          <Marker
            id="selected-observation"
            lngLat={[selected.longitude, selected.latitude]}
            anchor="center">
            <View
              pointerEvents="none"
              style={[styles.selectedRing, { borderColor: primary }]}
            />
          </Marker>
        ) : null}
      </Map>
      {basemap.showOsmAttribution && (
        <Pressable
          accessibilityRole="link"
          style={[styles.credit, { backgroundColor: surface }]}
          onPress={() =>
            void Linking.openURL('https://www.openstreetmap.org/copyright')
          }>
          <Text style={[styles.creditText, { color: onSurface }]}>
            {OSM_ATTRIBUTION}
          </Text>
        </Pressable>
      )}

      <View style={styles.topControls} pointerEvents="box-none">
        <View style={styles.topLeft} pointerEvents="box-none">
          <Pressable
            accessibilityState={{ expanded: legendOpen }}
            onPress={() => {
              setSelectedId(null);
              setLegendOpen(open => !open);
            }}
            style={[styles.chip, { backgroundColor: surface }]}
            accessibilityRole="button"
            accessibilityLabel={t('observations.map.legend')}>
            <Icon name="format-list-bulleted" size={16} color={strongText} />
            <Text style={[styles.chipText, { color: strongText }]}>
              {t('observations.map.legend')}
            </Text>
          </Pressable>
          {offlineNotice ? (
            <View style={[styles.offline, { backgroundColor: surface }]}>
              <Icon name="cloud-off-outline" size={16} color={onSurface} />
              <Text style={[styles.offlineText, { color: strongText }]}>
                {offlineNotice}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.topRight}>
          <Pressable
            onPress={onRecenter}
            style={[styles.iconButton, { backgroundColor: surface }]}
            accessibilityRole="button"
            accessibilityLabel={t('observations.map.fitAll')}>
            <Icon name="fit-to-screen-outline" size={22} color={strongText} />
          </Pressable>
          {basemap.downloadStyle || hasSavedAreas ? (
            <Pressable
              onPress={() => {
                setLegendOpen(false);
                onOpenOfflineMaps(viewBounds.current);
              }}
              style={[styles.iconButton, { backgroundColor: surface }]}
              accessibilityRole="button"
              accessibilityLabel={t('offlineMaps.title')}>
              <Icon
                name={
                  basemap.downloadStyle
                    ? 'download-circle-outline'
                    : 'map-check-outline'
                }
                size={22}
                color={strongText}
              />
            </Pressable>
          ) : null}
        </View>
      </View>

      {legendOpen && (
        <MapLegend legendEntries={legendEntries} formNames={formNames} />
      )}
      {selected && (
        <ObservationMapCard
          selected={selected}
          color={formColors[selected.formType]}
          formName={formNames[selected.formType] ?? selected.formType}
          onClose={() => setSelectedId(null)}
          onOpenObservation={onOpenObservation}
        />
      )}
      {clusterList && (
        <ObservationClusterList
          selection={clusterList}
          loadPage={loadPage}
          pointsById={pointsById}
          formNames={formNames}
          onClose={() => setClusterList(null)}
          onOpen={id => {
            setClusterList(null);
            onOpenObservation(id);
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  selectedRing: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 3,
  },
  topControls: {
    position: 'absolute',
    top: odeSpacing.sm,
    left: odeSpacing.sm,
    right: odeSpacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: odeSpacing.xs,
  },
  topLeft: {
    flex: 1,
    alignItems: 'flex-start',
    gap: odeSpacing.xs,
  },
  topRight: {
    gap: odeSpacing.xs,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: odeSpacing.xxs,
    paddingHorizontal: odeSpacing.sm,
    paddingVertical: odeSpacing.xs,
    borderRadius: 20,
    elevation: 3,
  },
  chipText: {
    fontSize: odeTypography.caption,
    fontWeight: '600',
  },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: odeSpacing.xs,
    paddingHorizontal: odeSpacing.sm,
    paddingVertical: odeSpacing.xs,
    borderRadius: odeRadius.inner,
    elevation: 3,
    maxWidth: '100%',
  },
  offlineText: {
    flexShrink: 1,
    fontSize: odeTypography.caption,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  credit: {
    alignItems: 'flex-end',
    paddingHorizontal: odeSpacing.sm,
    paddingVertical: 2,
  },
  creditText: {
    fontSize: odeTypography.caption,
    textDecorationLine: 'underline',
  },
});

export default ObservationMap;

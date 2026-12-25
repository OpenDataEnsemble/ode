import {
  boundsOfPoints,
  buildObservationMapSql,
  readMapPoints,
  framingPoints,
  mapObservationMapRow,
  OBSERVATION_MAP_POINT_LIMIT,
  parseObservationCoordinates,
} from '../observationMapQuery';
import { buildObservationListSql } from '../observationListQuery';

describe('buildObservationMapSql', () => {
  it('counts missing locations past the render limit and skips invalid fixes', async () => {
    const valid = { longitude: 30, latitude: 2 };
    const rows = [null, valid, '{}', valid, valid, null].map(
      (geolocation, i) => ({
        geolocation,
        observation_id: String(i),
        created_at: 10,
        updated_at: 12,
        synced_at: i === 5 ? null : 1700000000000,
      }),
    );
    const result = await readMapPoints({ limit: 2 }, async () => rows);
    expect(result).toMatchObject({
      total: 6,
      withoutLocation: 3,
      missingSynced: 2,
      truncated: true,
    });
    expect(result.points.map(p => p.observationId)).toEqual(['1', '3']);
  });
  it('counts missing GPS beyond the 5000th observation with tied timestamps', async () => {
    const rows = Array.from({ length: 5002 }, (_, i) => ({
      id: String(6000 - i),
      created_at: 3,
      geolocation: i === 5001 ? '' : { longitude: 2, latitude: 1 },
      synced_at: 1700000000000,
    }));
    const result = await readMapPoints({}, async (sql, params) => {
      expect(sql).not.toMatch(/\bdata\b/);
      const id = params.length > 1 ? Number(params.at(-2)) : Infinity;
      return rows
        .filter(row => Number(row.id) < id)
        .slice(0, Number(params.at(-1)));
    });
    expect(result.points).toHaveLength(OBSERVATION_MAP_POINT_LIMIT);
    expect(result).toMatchObject({
      truncated: true,
      missingSynced: 1,
      withoutLocation: 1,
      total: 5002,
    });
  });

  it('stops reading pages when the user changes filters', async () => {
    const controller = new AbortController();
    const page = jest.fn(async () => {
      controller.abort();
      return Array.from({ length: 1000 }, () => ({}));
    });
    await expect(
      readMapPoints({ signal: controller.signal }, page),
    ).rejects.toThrow('cancelled');
    expect(page).toHaveBeenCalledTimes(1);
  });

  it('applies exactly the same filters as the list', () => {
    const filters = {
      formType: 'water_point',
      syncStatus: 'pending' as const,
      search: 'abc',
    };
    const map = buildObservationMapSql(filters);
    const list = buildObservationListSql({ ...filters, page: 1 });
    expect(map.sql).toContain(list.countSql.split(' WHERE ')[1]);
    expect(map.params.slice(0, -1)).toEqual(list.countParams);
  });
});

describe('parseObservationCoordinates', () => {
  it('parses stored JSON', () => {
    expect(
      parseObservationCoordinates(
        JSON.stringify({ latitude: 0.3476, longitude: 32.5825, accuracy: 7 }),
      ),
    ).toEqual({ latitude: 0.3476, longitude: 32.5825, accuracy: 7 });
  });

  it.each([
    null,
    '',
    'not json',
    '{}',
    JSON.stringify({ latitude: 0, longitude: 0 }),
    JSON.stringify({ latitude: 95, longitude: 10 }),
    JSON.stringify({ latitude: 'x', longitude: 10 }),
    JSON.stringify({ latitude: ' ', longitude: 10 }),
  ])('rejects %p', raw => {
    expect(parseObservationCoordinates(raw)).toBeNull();
  });
});

describe('mapObservationMapRow', () => {
  it('maps a synced row', () => {
    const point = mapObservationMapRow({
      observation_id: 'obs-1',
      form_type: 'survey',
      created_at: 1_700_000_000_000,
      updated_at: 1_700_000_000_000,
      synced_at: 1_700_000_100_000,
      geolocation: JSON.stringify({ latitude: 1, longitude: 2 }),
    });
    expect(point).toMatchObject({
      observationId: 'obs-1',
      formType: 'survey',
      synced: true,
      latitude: 1,
      longitude: 2,
      accuracy: null,
    });
  });

  it('marks edits after the last sync as pending', () => {
    const point = mapObservationMapRow({
      observation_id: 'obs-2',
      form_type: 'survey',
      created_at: 1_700_000_000_000,
      updated_at: 1_700_000_200_000,
      synced_at: 1_700_000_100_000,
      geolocation: JSON.stringify({ latitude: 1, longitude: 2 }),
    });
    expect(point?.synced).toBe(false);
  });
});

describe('framing', () => {
  const cluster = [
    { latitude: 0.31, longitude: 32.58 },
    { latitude: 0.32, longitude: 32.59 },
    { latitude: 0.33, longitude: 32.57 },
    { latitude: 0.315, longitude: 32.585 },
  ];

  it('drops a far outlier from the framing', () => {
    const outlier = { latitude: 51.5, longitude: -0.12 };
    const framed = framingPoints([...cluster, outlier]);
    expect(framed).toHaveLength(4);
    expect(framed).not.toContainEqual(outlier);
  });

  it('keeps everything when points are spread evenly', () => {
    expect(framingPoints(cluster)).toHaveLength(4);
  });

  it('computes bounds as west, south, east, north', () => {
    expect(boundsOfPoints(cluster)).toEqual([32.57, 0.31, 32.59, 0.33]);
    expect(boundsOfPoints([])).toBeNull();
  });
});

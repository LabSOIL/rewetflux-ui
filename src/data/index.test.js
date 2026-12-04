import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { SEASONS } from '../utils/seasons';
import { describe, expect, it } from 'vitest';
import { createDataSource } from './index';
import site from './site.json';

const outline = { type: 'Polygon', coordinates: [[[8, 46], [8.1, 46], [8.1, 46.1], [8, 46]]] };

const document = {
  name: 'Fen',
  outline,
  tower: { lon: 8.05, lat: 46.05 },
  locations: [
    { name: 'Position 1', lon: 8.01, lat: 46.01, variables: ['co2', 'ch4', 'redox', 'temperature', 'moisture'] },
    { name: 'Position 2', lon: 8.02, lat: 46.02, variables: ['co2', 'ch4'] },
  ],
  values: [
    { location: 'Position 1', variable: 'redox', season: '2025-winter', option: 30, value: -120 },
    { location: 'Position 1', variable: 'redox', season: '2025-winter', option: 10, value: 250 },
    { location: 'Position 1', variable: 'co2', season: '2026-summer', option: 'covered', value: 4.5 },
    { location: 'Position 2', variable: 'co2', season: '2026-spring', option: 'uncovered', value: -1.25 },
    { location: 'Position 1', variable: 'moisture', season: '2026-summer', option: 15, value: 0.31 },
    { location: 'Position 2', variable: 'ch4', season: '2026-summer', option: 'uncovered', value: null },
  ],
};

describe('data source', () => {
  const source = createDataSource(document);

  it('returns a seasonal value as it is given, and null where none is given', () => {
    expect(source.getSeasonalAt('Position 1', 'redox', 10, '2025-winter')).toBe(250);
    expect(source.getSeasonalAt('Position 2', 'co2', 'uncovered', '2026-spring')).toBe(-1.25);
    expect(source.getSeasonalAt('Position 1', 'redox', 10, '2026-summer')).toBeNull();
    expect(source.getSeasonalAt('Position 2', 'ch4', 'uncovered', '2026-summer')).toBeNull();
    expect(source.getSeasonalAt('Nowhere', 'redox', 10, '2025-winter')).toBeNull();
  });

  it('gives the options a variable has values at, and none for a variable without values', () => {
    expect(source.getOptions('redox').sort((a, b) => a - b)).toEqual([10, 30]);
    expect(source.getOptions('moisture')).toEqual([15]);
    expect(source.getOptions('temperature')).toEqual([]);
  });

  it('lists the seasons with a value of a variable, at an option or at any', () => {
    expect(source.getSeasonsWithData('co2', 'covered')).toEqual(['2026-summer']);
    expect(source.getSeasonsWithData('co2')).toEqual(['2026-spring', '2026-summer']);
    expect(source.getSeasonsWithData('ch4')).toEqual([]);
  });

  it('gives each location with a value of a variable in a season its values by depth', () => {
    expect(source.getSeasonalProfiles('redox', '2025-winter')).toEqual([
      {
        id: 'Position 1',
        name: 'Position 1',
        geom: { 4326: { srid: 4326, x: 8.01, y: 46.01 } },
        values: { 10: 250, 30: -120 },
      },
    ]);
    expect(source.getSeasonalProfiles('redox', '2026-summer')).toEqual([]);
    expect(source.getSeasonalProfiles('moisture', '2026-summer')).toEqual([
      {
        id: 'Position 1',
        name: 'Position 1',
        geom: { 4326: { srid: 4326, x: 8.01, y: 46.01 } },
        values: { 15: 0.31 },
      },
    ]);
  });

  it('lists the site outline, and each location once under each profile type its variables are drawn at', () => {
    const area = source.getArea();
    expect(area.name).toBe('Fen');
    expect(area.geom).toEqual(outline);
    const ids = type => area.sensors.filter(s => s.profile_type === type).map(s => s.id);
    expect(ids('chamber')).toEqual(['Position 1', 'Position 2']);
    expect(ids('redox')).toEqual(['Position 1']);
    expect(ids('tms')).toEqual(['Position 1']);
  });

  it('gives the tower as [lon, lat], and null when the document places none', () => {
    expect(source.getTower()).toEqual([8.05, 46.05]);
    expect(createDataSource({ ...document, tower: undefined }).getTower()).toBeNull();
  });

  it('lists every location with no value when the document holds none', () => {
    const empty = createDataSource({ ...document, values: [] });
    expect(empty.getArea().sensors.filter(s => s.profile_type === 'chamber')).toHaveLength(2);
    expect(empty.getSeasonalAt('Position 1', 'redox', 10, '2025-winter')).toBeNull();
    expect(empty.getOptions('redox')).toEqual([]);
    expect(empty.getSeasonsWithData('redox')).toEqual([]);
  });
});

describe('built-in data file', () => {
  const FIELDS = ['location', 'option', 'season', 'value', 'variable'];
  const VARIABLES = ['co2', 'ch4', 'redox', 'temperature', 'moisture'];
  const SEASON_KEYS = SEASONS.map(s => s.key);

  it('holds only the outline, the tower, the locations and the seasonal values', () => {
    expect(Object.keys(site).sort()).toEqual(['locations', 'name', 'outline', 'tower', 'values']);
    for (const location of site.locations) {
      expect(Object.keys(location).sort()).toEqual(['lat', 'lon', 'name', 'variables']);
      for (const variable of location.variables) expect(VARIABLES).toContain(variable);
    }
  });

  it('holds each value as one row of a known location, variable and season, with no date or reading', () => {
    const names = new Set(site.locations.map(l => l.name));
    for (const row of site.values) {
      expect(Object.keys(row).sort()).toEqual(FIELDS);
      expect(names.has(row.location)).toBe(true);
      expect(VARIABLES).toContain(row.variable);
      expect(SEASON_KEYS).toContain(row.season);
    }
  });
});

describe('component imports', () => {
  it('no file under src/components imports a .json file', () => {
    const files = [];
    const walk = dir => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(jsx?|tsx?)$/.test(name)) files.push(path);
      }
    };
    walk(join(__dirname, '..', 'components'));
    const offenders = files.filter(f =>
      /from\s+['"][^'"]+\.json['"]|import\(\s*['"][^'"]+\.json['"]/.test(readFileSync(f, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});

describe('redox depths', () => {
  it('are the depths the built-in data holds redox at, shallowest first', async () => {
    const { REDOX_DEPTHS } = await import('./index');
    const held = [...new Set(site.values.filter(v => v.variable === 'redox').map(v => Number(v.option)))];
    expect(REDOX_DEPTHS).toEqual(held.sort((a, b) => a - b));
  });
});

describe('sliced variable', () => {
  it('is moisture, at the depths the built-in data holds it, shallowest first; every variable held is interpolated', async () => {
    const { SLICE_VARIABLE, SLICE_DEPTHS, isInterpolated } = await import('./index');
    expect(SLICE_VARIABLE).toBe('moisture');
    expect((await import('./index')).OPENING_VARIABLE).toBe('co2');
    const held = new Set(site.values.map(v => v.variable));
    expect(['co2', 'ch4', 'redox', 'temperature', 'moisture', 'h2o'].filter(isInterpolated)).toEqual(
      ['co2', 'ch4', 'redox', 'temperature', 'moisture'].filter(v => held.has(v)),
    );
    const depths = [...new Set(site.values.filter(v => v.variable === 'moisture').map(v => Number(v.option)))];
    expect(SLICE_DEPTHS).toEqual(depths.sort((a, b) => a - b));
  });
});

describe('sliceLayers', () => {
  // An invented orchard: soil probes at depths, a canopy reading by its sheltered or open setting.
  const orchard = createDataSource({
    name: 'Orchard',
    outline: { type: 'Polygon', coordinates: [[[7.5, 46.5], [7.501, 46.5], [7.5, 46.501], [7.5, 46.5]]] },
    locations: [{ name: 'Row 1', lon: 7.5002, lat: 46.5002, variables: ['redox', 'co2'] }],
    values: [
      { location: 'Row 1', variable: 'redox', season: 'spring', option: 30, value: 12 },
      { location: 'Row 1', variable: 'redox', season: 'spring', option: 10, value: 40 },
      { location: 'Row 1', variable: 'co2', season: 'spring', option: 'sheltered', value: 1.5 },
      { location: 'Row 1', variable: 'co2', season: 'spring', option: 'open', value: 2.5 },
    ],
  });

  it('gives a variable held at depths a layer per depth, shallowest first, keyed by the depth', async () => {
    const { sliceLayers } = await import('./index');
    expect(sliceLayers('redox', 30, orchard)).toEqual([
      { key: 10, depth: 10, label: '10 cm' },
      { key: 30, depth: 30, label: '30 cm' },
    ]);
  });

  it('gives a variable held by setting one layer at the ground, for the setting shown', async () => {
    const { sliceLayers } = await import('./index');
    expect(sliceLayers('co2', 'open', orchard)).toEqual([{ key: 'open', depth: 0, label: 'open' }]);
    expect(sliceLayers('h2o', null, orchard)).toEqual([]);
  });
});

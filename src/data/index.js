import site from './site.json';
import { SEASONS } from '../utils/seasons';

/*
 * The site's data as the project defines it: one value per location, variable, season and option,
 * aggregated by the project before it reaches the site. The file holds the site's outline, its
 * measurement locations and the values:
 *
 *   {
 *     "name": "Site",
 *     "outline": { "type": "Polygon", "coordinates": [...] },
 *     "tower": { "lon": 8.01, "lat": 46.01 },
 *     "locations": [{ "name": "Position 1", "lon": 8.01, "lat": 46.01, "variables": ["co2", "redox"] }],
 *     "values": [{ "location": "Position 1", "variable": "redox", "season": "winter", "option": 15, "value": 120 }]
 *   }
 *
 * A variable is 'co2', 'ch4', 'redox', 'temperature' or 'moisture'; a season is a key of SEASONS; the
 * option is a depth in cm, or for a flux the chamber setting ('uncovered' or 'covered'). A value is
 * returned as it is given: nothing here averages, filters or dates a reading.
 */

const PROFILE_TYPES = { co2: 'chamber', ch4: 'chamber', redox: 'redox', temperature: 'tms', moisture: 'tms' };

const valueKey = (location, variable, option, season) => `${location}|${variable}|${option}|${season}`;

// A location in the shape the views read: an id, a name and a point geometry.
const sensorOf = location => ({
  id: location.name,
  name: location.name,
  geom: { 4326: { srid: 4326, x: location.lon, y: location.lat } },
  variables: location.variables ?? [],
});

/**
 * Reads the site's data from one built-in JSON document. This is the only code that knows where the
 * data comes from and how it is laid out.
 */
export function createDataSource(document) {
  const sensors = (document.locations ?? []).map(sensorOf);
  const values = new Map();
  const options = new Map();
  const seasons = new Set();
  const add = (map, key, item) => map.set(key, (map.get(key) ?? new Set()).add(item));
  for (const row of document.values ?? []) {
    if (typeof row.value !== 'number') continue;
    values.set(valueKey(row.location, row.variable, row.option, row.season), row.value);
    add(options, row.variable, row.option);
    seasons.add(`${row.variable}|${row.option}|${row.season}`).add(`${row.variable}||${row.season}`);
  }

  // A variable's value at a location over a season, at an option, or null without one.
  const seasonalAt = (id, variable, option, season) => values.get(valueKey(id, variable, option, season)) ?? null;

  // Each location with a value of a variable in the season, by depth in cm.
  const seasonalProfiles = (variable, season) => {
    const depths = [...(options.get(variable) ?? [])];
    return sensors.flatMap(sensor => {
      const byDepth = depths.map(depth => [depth, seasonalAt(sensor.id, variable, depth, season)]);
      if (!byDepth.some(([, value]) => value != null)) return [];
      return [{ id: sensor.id, name: sensor.name, geom: sensor.geom, values: Object.fromEntries(byDepth) }];
    });
  };

  const area = {
    id: document.name ?? 'site',
    name: document.name ?? 'Site',
    geom: document.outline ?? null,
    // A location is listed once under each profile type its variables are drawn at.
    sensors: sensors.flatMap(sensor =>
      [...new Set(sensor.variables.map(v => PROFILE_TYPES[v]).filter(Boolean))].map(profile_type => ({
        ...sensor,
        profile_type,
      })),
    ),
  };

  return {
    getArea: () => area,
    // The tower's position as [lon, lat], or null when the document gives none.
    getTower: () => (document.tower ? [document.tower.lon, document.tower.lat] : null),
    getSeasonalAt: seasonalAt,
    // The keys of the seasons with a value of a variable, at an option or, without one, at any.
    getSeasonsWithData: (variable, option = null) =>
      SEASONS.map(({ key }) => key).filter(key => seasons.has(`${variable}|${option ?? ''}|${key}`)),
    // Each location with a value of a variable in a season, by depth: { id, name, geom, values }.
    getSeasonalProfiles: seasonalProfiles,
    // The options (depths in cm, or chamber settings) a variable has values at, in the order first given.
    getOptions: variable => [...(options.get(variable) ?? [])],
  };
}

const source = createDataSource(site);

export const getArea = source.getArea;
export const getTower = source.getTower;
export const getSeasonalAt = source.getSeasonalAt;
export const getSeasonsWithData = source.getSeasonsWithData;
export const getSeasonalProfiles = source.getSeasonalProfiles;
export const getOptions = source.getOptions;

/** The depths in cm the data holds redox values at, shallowest first. */
export const REDOX_DEPTHS = source
  .getOptions('redox')
  .map(Number)
  .sort((a, b) => a - b);

/** The variable the site opens on: the CO₂ flux. */
export const OPENING_VARIABLE = 'co2';

/** The variable the 3D view draws as slices at its depths: soil moisture. */
export const SLICE_VARIABLE = 'moisture';

/**
 * Whether the site draws a variable's interpolated field, in 2D and in 3D: every variable the data
 * holds, each by the project's mapping method, under its points.
 */
export const isInterpolated = variable => source.getOptions(variable).length > 0;

/**
 * The layers the 3D view draws a variable as, shallowest first, `[{ key, depth, label }]`: one per
 * depth in cm where its options are depths, else the one option shown, at the ground. `key` is the
 * option a layer draws.
 */
export function sliceLayers(variable, option, from = source) {
  const options = from.getOptions(variable);
  if (options.length && options.every(o => Number.isFinite(Number(o)))) {
    return options
      .map(Number)
      .sort((a, b) => a - b)
      .map(depth => ({ key: depth, depth, label: `${depth} cm` }));
  }
  return option == null ? [] : [{ key: option, depth: 0, label: String(option) }];
}

/** The depths in cm the data holds values of the sliced variable at, shallowest first. */
export const SLICE_DEPTHS = source
  .getOptions(SLICE_VARIABLE)
  .map(Number)
  .sort((a, b) => a - b);

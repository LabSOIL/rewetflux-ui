import measurements from './measurements.json';
import { SEASONS, seasonOf } from '../utils/seasons';

const hasRows = rows => Array.isArray(rows) && rows.length > 0;
const hasProfile = profile =>
  profile != null && typeof profile === 'object' && Array.isArray(profile.parameters);

// The TMS profile a position reports: the one at its shallowest logger depth.
// A position with loggers at several depths reports the shallowest.
function loggerProfile(sensor) {
  const profiles = (sensor.tms_profiles ?? []).filter(hasProfile);
  const depth = profile => Math.min(...profile.parameters.map(p => p.depth_cm));
  return profiles.reduce(
    (shallowest, profile) => (!shallowest || depth(profile) < depth(shallowest) ? profile : shallowest),
    null,
  );
}

const REDOX_TOP_CHANNEL = 'ch1_5cm_mv';
const REDOX_BOTTOM_CHANNEL = 'ch4_35cm_mv';

// The top (5 cm) and bottom (35 cm) channels of the latest redox reading.
function latestRedox(sensor) {
  if (!hasRows(sensor.redox_data)) return null;
  const latest = sensor.redox_data.reduce((a, r) =>
    Date.parse(r.measured_on) > Date.parse(a.measured_on) ? r : a,
  );
  return { top: latest[REDOX_TOP_CHANNEL] ?? null, bottom: latest[REDOX_BOTTOM_CHANNEL] ?? null };
}

// The last value present in a logger parameter of the position's shallowest profile.
function latestLoggerValue(sensor, parameterName) {
  const parameter = loggerProfile(sensor)?.parameters.find(p => p.name === parameterName);
  return parameter?.values.findLast(v => typeof v === 'number') ?? null;
}

const REDOX_CHANNELS = {
  5: 'ch1_5cm_mv',
  15: 'ch2_15cm_mv',
  25: 'ch3_25cm_mv',
  35: 'ch4_35cm_mv',
};
const LOGGER_PARAMETERS = { temperature: 'soil_temperature', moisture: 'vwc' };

const DAY_MS = 24 * 60 * 60 * 1000;
const mean = values => {
  const numbers = values.filter(v => typeof v === 'number');
  return numbers.length ? numbers.reduce((a, b) => a + b, 0) / numbers.length : null;
};

const FLUX_FIELDS = { co2: 'flux_co2_umol_m2_s', ch4: 'flux_ch4_nmol_m2_s' };

// A position's chamber runs of a setting taken in a season.
const fluxInSeason = (sensor, setting, season) =>
  (sensor.flux_data ?? []).filter(r => r.setting === setting && seasonOf(r.measured_on) === season);

// A position's redox readings taken in a season.
const redoxInSeason = (sensor, season) => (sensor.redox_data ?? []).filter(r => seasonOf(r.measured_on) === season);

// The readings behind a variable's value at a position over a season, each with a value, as
// [{ day: '2030-07-14', value }]: at one depth in cm, or for a flux, the runs at one chamber setting.
function seasonalReadings(sensor, variable, option, season) {
  const withValue = rows => rows.filter(r => typeof r.value === 'number');
  const dayOf = iso => iso.slice(0, 10);
  if (FLUX_FIELDS[variable]) {
    const field = FLUX_FIELDS[variable];
    return withValue(fluxInSeason(sensor, option, season).map(r => ({ day: dayOf(r.measured_on), value: r[field] })));
  }
  if (variable === 'redox') {
    const channel = REDOX_CHANNELS[option];
    if (!channel) return [];
    return withValue(redoxInSeason(sensor, season).map(r => ({ day: dayOf(r.measured_on), value: r[channel] })));
  }
  const profile = (sensor.tms_profiles ?? [])
    .filter(hasProfile)
    .find(p => p.start && p.parameters.some(q => q.depth_cm === option));
  const parameter = profile?.parameters.find(p => p.name === LOGGER_PARAMETERS[variable]);
  if (!parameter) return [];
  const first = Date.parse(`${profile.start.slice(0, 10)}T00:00:00Z`);
  const days = parameter.values.map((value, i) => ({ day: dayOf(new Date(first + i * DAY_MS).toISOString()), value }));
  return withValue(days.filter(r => seasonOf(r.day) === season));
}

/**
 * The value of a variable ('co2', 'ch4', 'redox', 'temperature' or 'moisture') over a season, or
 * null: the mean of the readings taken in its three months, at one depth in cm, or for a flux, of
 * the runs at one chamber setting. Data that comes aggregated by season holds one reading per
 * season, which the mean returns as it is.
 */
const seasonalAtDepth = (sensor, variable, option, season) =>
  mean(seasonalReadings(sensor, variable, option, season).map(r => r.value));

// The days, earliest first, of the readings a seasonal value is the mean of.
const seasonalDaysOf = (sensor, variable, option, season) =>
  [...new Set(seasonalReadings(sensor, variable, option, season).map(r => r.day))].sort();

/** The keys of the seasons in which any of `sensors` has a reading of a variable at an option. */
export function seasonsWithData(sensors, variable, option) {
  return SEASONS.filter(({ key }) => sensors.some(sensor => seasonalReadings(sensor, variable, option, key).length > 0)).map(
    ({ key }) => key,
  );
}

const LATEST = {
  redox: latestRedox,
  temperature: sensor => latestLoggerValue(sensor, 'soil_temperature'),
  moisture: sensor => latestLoggerValue(sensor, 'vwc'),
};

// profile_type values a position is listed under, from the data it carries.
// A position that already names its profile_type is listed as given.
function profileTypes(sensor) {
  if (sensor.profile_type) return [sensor.profile_type];
  const types = [];
  if (hasRows(sensor.flux_data)) types.push('chamber');
  if (hasRows(sensor.redox_data)) types.push('redox');
  if (loggerProfile(sensor)) types.push('tms');
  return types;
}

/**
 * Reads the site's data from one built-in JSON document and returns it in the
 * shapes soil-api's public routes serve. This is the only code that knows where
 * the data comes from.
 */
export function createDataSource(document) {
  const area = document.areas[0] ?? null;
  const sensors = area ? area.sensors : [];
  const find = id => sensors.find(s => s.id === id) ?? null;

  const history = (id, field, empty) => {
    const sensor = find(id);
    if (!sensor) return null;
    return {
      id: sensor.id,
      name: sensor.name,
      geom: sensor.geom,
      [field]: sensor[field] ?? empty,
    };
  };

  const tmsProfile = id => {
    const sensor = find(id);
    return sensor ? loggerProfile(sensor) : null;
  };

  // The latest value of a variable ('redox', 'temperature' or 'moisture') at a position, or null.
  const latest = (id, variable) => {
    const sensor = find(id);
    return sensor ? LATEST[variable](sensor) : null;
  };

  const seasonalAt = (id, variable, depth, season) => {
    const sensor = find(id);
    return sensor ? seasonalAtDepth(sensor, variable, depth, season) : null;
  };

  // The days, earliest first, a position's seasonal value is computed from; empty without one.
  const seasonalDays = (id, variable, option, season) => {
    const sensor = find(id);
    return sensor ? seasonalDaysOf(sensor, variable, option, season) : [];
  };

  // Each position's redox over a season, as mV by depth in cm; positions without a reading in it are left out.
  const seasonalRedoxProfiles = season =>
    sensors.flatMap(sensor => {
      if (!redoxInSeason(sensor, season).length) return [];
      const values = Object.fromEntries(
        Object.keys(REDOX_CHANNELS).map(depth => [depth, seasonalAtDepth(sensor, 'redox', Number(depth), season)]),
      );
      return [{ id: sensor.id, name: sensor.name, geom: sensor.geom, values }];
    });

  return {
    getArea() {
      if (!area) return null;
      return {
        ...area,
        sensors: sensors.flatMap(sensor =>
          profileTypes(sensor).map(profile_type => ({ ...sensor, profile_type })),
        ),
      };
    },
    getFlux: id => history(id, 'flux_data', []),
    getRedox: id => history(id, 'redox_data', []),
    getTemperature: tmsProfile,
    getMoisture: tmsProfile,
    getLatest: latest,
    getSeasonalAt: seasonalAt,
    getSeasonalDays: seasonalDays,
    getSeasonsWithData: (variable, option) => seasonsWithData(sensors, variable, option),
    getSeasonalRedoxProfiles: seasonalRedoxProfiles,
  };
}

const source = createDataSource(measurements);

export const getArea = source.getArea;
export const getFlux = source.getFlux;
export const getRedox = source.getRedox;
export const getTemperature = source.getTemperature;
export const getMoisture = source.getMoisture;
export const getLatest = source.getLatest;
export const getSeasonalAt = source.getSeasonalAt;
export const getSeasonalDays = source.getSeasonalDays;
export const getSeasonalRedoxProfiles = source.getSeasonalRedoxProfiles;

// The seasons the map steps through: each layer's readings are aggregated over three months, one
// value per season. Winter takes December with the January and February after it.

export const SEASONS = [
  { key: 'winter', label: 'Winter', months: [12, 1, 2] },
  { key: 'spring', label: 'Spring', months: [3, 4, 5] },
  { key: 'summer', label: 'Summer', months: [6, 7, 8] },
  { key: 'autumn', label: 'Autumn', months: [9, 10, 11] },
];

/** The season a day ('2030-07-14', or a timestamp starting with one) falls in: 'summer'. */
export function seasonOf(iso) {
  const month = Number(iso.slice(5, 7));
  return SEASONS.find(s => s.months.includes(month)).key;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const isLogger = layer => layer === 'temperature' || layer === 'moisture';
const LOGGER_PARAMETERS = { temperature: 'soil_temperature', moisture: 'vwc' };

// The days a layer has readings on, from the data its positions carry.
function readingDays(layer, sensors) {
  if (layer === 'co2' || layer === 'ch4') return sensors.flatMap(s => (s.flux_data ?? []).map(r => r.measured_on));
  if (layer === 'redox') return sensors.flatMap(s => (s.redox_data ?? []).map(r => r.measured_on));
  if (!isLogger(layer)) return [];
  const days = [];
  for (const sensor of sensors) {
    for (const profile of sensor.tms_profiles ?? []) {
      if (!profile?.start) continue;
      const first = Date.parse(`${profile.start.slice(0, 10)}T00:00:00Z`);
      for (const parameter of profile.parameters ?? []) {
        if (parameter.name !== LOGGER_PARAMETERS[layer]) continue;
        parameter.values.forEach((value, i) => {
          if (typeof value === 'number') days.push(new Date(first + i * DAY_MS).toISOString());
        });
      }
    }
  }
  return days;
}

/** The season the map opens on for a layer: the one of its latest reading, or summer without readings. */
export function openingSeason(layer, sensors = []) {
  const days = readingDays(layer, sensors);
  if (!days.length) return 'summer';
  return seasonOf(days.reduce((latest, day) => (day > latest ? day : latest)));
}

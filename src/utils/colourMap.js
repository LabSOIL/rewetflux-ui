import chroma from 'chroma-js';
import { theme } from '../theme';

const PALETTES = theme.scales;

export function colormap(value, min, max, palette = 'redox') {
  if (value == null || !isFinite(value)) return null;
  
  const range = max - min;
  if (range === 0) return PALETTES[palette][0];
  
  const normalized = (value - min) / range;
  const clampedNorm = Math.max(0, Math.min(1, normalized));
  
  const colorStops = PALETTES[palette] || PALETTES.redox;
  const color = chroma.scale(colorStops).domain([0, 1])(clampedNorm);
  
  return color.hex();
}

export function getColorScale(palette = 'redox', min, max) {
  const colorStops = PALETTES[palette] || PALETTES.redox;
  return chroma.scale(colorStops).domain([min, max]);
}

export function getPalette(palette = 'redox') {
  return PALETTES[palette] || PALETTES.redox;
}

/** The map layer each selectable variable draws, on the 2D map and in the 3D scene. */
export const LAYER_FOR_VARIABLE = {
  co2: 'CO2',
  ch4: 'CH4',
  redox: 'Redox',
  temperature: 'Temperature',
  moisture: 'Moisture',
};

/** The variable a layer draws: the data module's key for it. */
export const VARIABLE_FOR_LAYER = Object.fromEntries(Object.entries(LAYER_FOR_VARIABLE).map(([v, l]) => [l, v]));

const LEGEND_TITLES = {
  CO2: 'CO₂ flux [µmol m⁻² s⁻¹]',
  CH4: 'CH₄ flux [nmol m⁻² s⁻¹]',
  Temperature: 'Temperature [°C]',
  Moisture: 'Moisture [VWC]',
  Redox: 'Redox [mV]',
};

const FLUX_LAYERS = new Set(['CO2', 'CH4']);

/** The sensor profile type whose positions carry each layer's markers, on the 2D map and in the 3D scene. */
export const PROFILE_TYPE_FOR_DATA = {
  CO2: 'chamber',
  CH4: 'chamber',
  Temperature: 'chamber',
  Moisture: 'chamber',
  Redox: 'redox',
};

/**
 * The legend of a layer (`CO2`, `CH4`, `Temperature`, `Moisture` or `Redox`), or null for any other:
 * its title, colour scale and range. The fluxes, temperature and moisture span `values`, rounded
 * outwards, and redox spans `redoxMin` to `redoxMax`. A flux's scale is diverging with its middle at
 * zero, uptake below and emission above. The 2D map and the 3D scene both draw from it.
 */
export function variableLegend(variable, { values = [], redoxMin = 0, redoxMax = 1 } = {}) {
  const title = LEGEND_TITLES[variable];
  if (!title) return null;
  if (variable === 'Redox') {
    return { title, colorScale: getColorScale('redox', redoxMin, redoxMax), minVal: redoxMin, maxVal: redoxMax };
  }
  const finite = values.filter(v => typeof v === 'number');
  const minVal = finite.length ? Math.floor(Math.min(...finite)) : 0;
  const maxVal = finite.length ? Math.ceil(Math.max(...finite)) : 1;
  if (FLUX_LAYERS.has(variable)) {
    const domain = minVal < 0 && maxVal > 0 ? [minVal, 0, maxVal] : [minVal, maxVal];
    return { title, colorScale: chroma.scale(getPalette('redox')).domain(domain), minVal, maxVal };
  }
  return {
    title,
    colorScale: chroma.scale(getPalette(variable === 'Temperature' ? 'temperature' : 'moisture')).domain([minVal, maxVal]),
    minVal,
    maxVal,
  };
}

/** The hex colour of a value on a legend, or null when there is no value. */
export function positionColour(legend, value) {
  if (value == null || !isFinite(value)) return null;
  return legend.colorScale(value).hex();
}

/**
 * A reading with its unit, as the map's hover names it; moisture is shown as a percentage. `option`
 * is the depth in cm, or a flux's chamber setting.
 */
export function valueText(variable, value, option) {
  if (value == null) return 'No data';
  if (variable === 'CO2') return `${value.toFixed(2)} µmol m⁻² s⁻¹, ${option}`;
  if (variable === 'CH4') return `${value.toFixed(1)} nmol m⁻² s⁻¹, ${option}`;
  if (variable === 'Redox') return `${value.toFixed(1)} mV at ${option} cm`;
  if (variable === 'Temperature') return `${value.toFixed(1)} °C`;
  if (variable === 'Moisture') return `${(value * 100).toFixed(1)} %`;
  return 'No data';
}

const LOGGER_LAYERS = new Set(['Temperature', 'Moisture']);
const dayText = day =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const listText = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/**
 * What a position's seasonal value rests on, as its hover names it, from the days of its readings
 * ('2030-07-14', earliest first), or null without any: the day of a single visit, the days a mean
 * is taken over, or for a logger's daily values their count and span.
 */
export function basisText(variable, days) {
  if (!days?.length) return null;
  if (LOGGER_LAYERS.has(variable)) {
    const span = days.length === 1 ? dayText(days[0]) : `${dayText(days[0])} to ${dayText(days.at(-1))}`;
    return `Mean of ${days.length} daily ${days.length === 1 ? 'value' : 'values'}, ${span}`;
  }
  if (days.length === 1) return `Measured on ${dayText(days[0])}`;
  return `Mean of visits on ${listText(days.map(dayText))}`;
}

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

const LEGEND_TITLES = {
  Temperature: 'Temperature [°C]',
  Moisture: 'Moisture [VWC]',
  Redox: 'Redox [mV]',
};

/** The sensor profile type whose positions carry each layer's markers, on the 2D map and in the 3D scene. */
export const PROFILE_TYPE_FOR_DATA = {
  Temperature: 'chamber',
  Moisture: 'chamber',
  Redox: 'redox',
};

/**
 * The legend of a variable drawn as a layer (`Temperature`, `Moisture` or `Redox`), or null for any
 * other: its title, colour scale and range. Temperature and moisture span `values`, rounded outwards,
 * and redox spans `redoxMin` to `redoxMax`. The 2D map and the 3D scene both draw from it.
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

/** A reading with its unit, as the map's hover names it; moisture is shown as a percentage. */
export function valueText(variable, value, depth) {
  if (value == null) return 'No data';
  if (variable === 'Redox') return `${value.toFixed(1)} mV at ${depth} cm`;
  if (variable === 'Temperature') return `${value.toFixed(1)} °C`;
  if (variable === 'Moisture') return `${(value * 100).toFixed(1)} %`;
  return 'No data';
}

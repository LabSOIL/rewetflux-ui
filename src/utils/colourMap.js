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
  Moisture: 'Moisture, estimated VWC [%]',
  Redox: 'Redox [mV]',
};

const FLUX_LAYERS = new Set(['CO2', 'CH4']);

/** The sensor profile type whose positions carry each layer's markers, on the 2D map and in the 3D scene. */
export const PROFILE_TYPE_FOR_DATA = {
  CO2: 'chamber',
  CH4: 'chamber',
  Temperature: 'tms',
  Moisture: 'tms',
  Redox: 'redox',
};

/**
 * The legend of a layer (`CO2`, `CH4`, `Temperature`, `Moisture` or `Redox`), or null for any other:
 * its title, colour scale and range. The fluxes, temperature and moisture span `values` from the
 * lowest to the highest (half a unit either side of a single value), as the project's maps do,
 * and redox spans `redoxMin` to `redoxMax`. A flux's scale is diverging with its middle at
 * zero, uptake below and emission above. The 2D map and the 3D scene both draw from it.
 */
export function variableLegend(variable, { values = [], redoxMin = 0, redoxMax = 1 } = {}) {
  const title = LEGEND_TITLES[variable];
  if (!title) return null;
  if (variable === 'Redox') {
    return { title, colorScale: getColorScale('redox', redoxMin, redoxMax), minVal: redoxMin, maxVal: redoxMax };
  }
  const finite = values.filter(v => typeof v === 'number');
  let minVal = finite.length ? Math.min(...finite) : 0;
  let maxVal = finite.length ? Math.max(...finite) : 1;
  if (minVal === maxVal) {
    minVal -= 0.5;
    maxVal += 0.5;
  }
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

/**
 * A legend's value as its scale labels it: whole numbers over a span of 50 or more, one decimal
 * over 5 or more, else two.
 */
export function legendLabel(value, minVal, maxVal) {
  const span = Math.abs(maxVal - minVal);
  const decimals = span >= 50 ? 0 : span >= 5 ? 1 : 2;
  return Number(value).toFixed(decimals);
}

/**
 * A value with its depth or chamber setting: a soil logger's depth before its value, which names no
 * depth itself; null where there is no value.
 */
export function readingText(variable, value, option) {
  if (!Number.isFinite(value)) return null;
  const depth = variable === 'Temperature' || variable === 'Moisture' ? `${option} cm: ` : '';
  return `${depth}${valueText(variable, value, option)}`;
}

/** An interpolated value as the hover over a field names it; null where the field has no value. */
export function fieldText(variable, value, option) {
  const text = readingText(variable, value, option);
  return text && `${text} (interpolated)`;
}

/** The hex colour of a value on a legend, or null when there is no value. */
export function positionColour(legend, value) {
  if (value == null || !isFinite(value)) return null;
  return legend.colorScale(value).hex();
}

/**
 * A reading with its unit, as the map's hover names it; moisture is held and shown as a percentage. `option`
 * is the depth in cm, or a flux's chamber setting.
 */
export function valueText(variable, value, option) {
  if (value == null) return 'No data';
  if (variable === 'CO2') return `${value.toFixed(2)} µmol m⁻² s⁻¹, ${option}`;
  if (variable === 'CH4') return `${value.toFixed(1)} nmol m⁻² s⁻¹, ${option}`;
  if (variable === 'Redox') return `${value.toFixed(1)} mV at ${option} cm`;
  if (variable === 'Temperature') return `${value.toFixed(1)} °C`;
  if (variable === 'Moisture') return `${value.toFixed(1)} %`;
  return 'No data';
}

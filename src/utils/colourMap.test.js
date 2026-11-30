import { describe, expect, it } from 'vitest';
import chroma from 'chroma-js';
import { colormap, getColorScale, getPalette, positionColour, valueText, variableLegend, basisText } from './colourMap';

describe('colormap', () => {
  it('returns null for a value that is not finite', () => {
    expect(colormap(null, 0, 1)).toBeNull();
    expect(colormap(undefined, 0, 1)).toBeNull();
    expect(colormap(NaN, 0, 1)).toBeNull();
    expect(colormap(Infinity, 0, 1)).toBeNull();
  });

  it('returns the first palette colour when min equals max', () => {
    expect(colormap(5, 5, 5, 'redox')).toBe(getPalette('redox')[0]);
    expect(colormap(5, 5, 5, 'moisture')).toBe(getPalette('moisture')[0]);
  });
});

describe('variableLegend', () => {
  it('titles each variable with its unit', () => {
    expect(variableLegend('Temperature', { values: [1] }).title).toBe('Temperature [°C]');
    expect(variableLegend('Moisture', { values: [0.2] }).title).toBe('Moisture [VWC]');
    expect(variableLegend('Redox', { redoxMin: -50, redoxMax: 400 }).title).toBe('Redox [mV]');
  });

  it('rounds the range of temperature and moisture outwards, and takes redox as given', () => {
    const t = variableLegend('Temperature', { values: [2.4, 9.1, 5] });
    expect([t.minVal, t.maxVal]).toEqual([2, 10]);
    const r = variableLegend('Redox', { redoxMin: -50.5, redoxMax: 400.2 });
    expect([r.minVal, r.maxVal]).toEqual([-50.5, 400.2]);
  });

  it('spans 0 to 1 when there are no values', () => {
    const t = variableLegend('Moisture', { values: [] });
    expect([t.minVal, t.maxVal]).toEqual([0, 1]);
  });

  it('draws the scale of the variable palette over its range', () => {
    const t = variableLegend('Temperature', { values: [0, 10] });
    expect(t.colorScale(0).hex()).toBe(chroma.scale(getPalette('temperature')).domain([0, 10])(0).hex());
    const r = variableLegend('Redox', { redoxMin: 0, redoxMax: 10 });
    expect(r.colorScale(10).hex()).toBe(getColorScale('redox', 0, 10)(10).hex());
  });

  it('has no legend for a variable that is not drawn as a layer', () => {
    expect(variableLegend(null, {})).toBeNull();
  });
});

describe('positionColour', () => {
  const legend = variableLegend('Temperature', { values: [0, 10] });
  it('colours a value on the legend scale and a missing one not at all', () => {
    expect(positionColour(legend, 10)).toBe(legend.colorScale(10).hex());
    expect(positionColour(legend, null)).toBeNull();
  });
});

describe('valueText', () => {
  it('names the value with its unit', () => {
    expect(valueText('Temperature', 4.26, 5)).toBe('4.3 °C');
    expect(valueText('Moisture', 0.3141, 5)).toBe('31.4 %');
    expect(valueText('Redox', 120.04, 15)).toBe('120.0 mV at 15 cm');
    expect(valueText('Redox', null, 15)).toBe('No data');
  });
});

describe('basisText', () => {
  it('names a single visit by its day', () => {
    expect(basisText('Redox', ['2025-10-09'])).toBe('Measured on 9 Oct 2025');
  });

  it('lists every day of a mean with its year, so a season spanning two years shows both', () => {
    expect(basisText('CO2', ['2025-05-20', '2025-05-28', '2026-05-27'])).toBe(
      'Mean of visits on 20 May 2025, 28 May 2025 and 27 May 2026',
    );
  });

  it('gives a logger season its count of daily values and their span', () => {
    expect(basisText('Temperature', ['2025-07-15', '2025-07-16', '2025-08-31'])).toBe(
      'Mean of 3 daily values, 15 Jul 2025 to 31 Aug 2025',
    );
  });

  it('gives nothing without a reading', () => {
    expect(basisText('CH4', [])).toBeNull();
  });
});

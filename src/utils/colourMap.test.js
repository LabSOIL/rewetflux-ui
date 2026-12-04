import { describe, expect, it } from 'vitest';
import chroma from 'chroma-js';
import { colormap, fieldText, getColorScale, getPalette, legendLabel, positionColour, valueText, variableLegend } from './colourMap';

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
    expect(variableLegend('Moisture', { values: [20] }).title).toBe('Moisture, estimated VWC [%]');
    expect(variableLegend('Redox', { redoxMin: -50, redoxMax: 400 }).title).toBe('Redox [mV]');
  });

  it('rounds the range of temperature and moisture outwards, and takes redox as given', () => {
    const t = variableLegend('Temperature', { values: [2.4, 9.1, 5] });
    expect([t.minVal, t.maxVal]).toEqual([2.4, 9.1]);
    const one = variableLegend('Moisture', { values: [84.2] });
    expect([one.minVal, one.maxVal]).toEqual([83.7, 84.7]);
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
    expect(valueText('Moisture', 31.41, 5)).toBe('31.4 %');
    expect(valueText('Redox', 120.04, 15)).toBe('120.0 mV at 15 cm');
    expect(valueText('Redox', null, 15)).toBe('No data');
  });
});

describe('fieldText', () => {
  it('names an interpolated value with its depth, or the chamber setting a flux is read at', () => {
    expect(fieldText('Moisture', 85.24, 15)).toBe('15 cm: 85.2 % (interpolated)');
    expect(fieldText('Temperature', 4.26, 60)).toBe('60 cm: 4.3 °C (interpolated)');
    expect(fieldText('Redox', 120.04, 15)).toBe('120.0 mV at 15 cm (interpolated)');
    expect(fieldText('CO2', 3.214, 'uncovered')).toBe('3.21 µmol m⁻² s⁻¹, uncovered (interpolated)');
    expect(fieldText('CH4', NaN, 'covered')).toBeNull();
  });
});

describe('legendLabel', () => {
  it('gives whole numbers over a wide span and decimals over a narrow one', () => {
    expect(legendLabel(412.4, -150, 412.4)).toBe('412');
    expect(legendLabel(89.91, 82.06, 89.91)).toBe('89.9');
    expect(legendLabel(4.567, 4.2, 5.1)).toBe('4.57');
    expect(legendLabel(9.1, 2.4, 9.1)).toBe('9.1');
  });
});


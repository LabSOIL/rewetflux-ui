import { describe, expect, it } from 'vitest';
import { variableLegend } from '../../utils/colourMap';
import { fieldPixels, fieldPoints } from './fieldImage';

// An invented triangular orchard of about 75 by 55 m with three loggers, one of them without a value.
const sensor = (id, lon, lat) => ({ id, name: id, profile_type: 'tms', geom: { 4326: { x: lon, y: lat } } });
const ORCHARD = {
  id: 'orchard',
  geom: { coordinates: [[[7.5, 46.5], [7.501, 46.5], [7.5, 46.5005], [7.5, 46.5]]] },
  sensors: [
    sensor('a', 7.5002, 46.5001),
    sensor('b', 7.5006, 46.5001),
    sensor('c', 7.5003, 46.5002),
    { ...sensor('d', 7.5001, 46.5003), profile_type: 'chamber' },
  ],
};
const READINGS = { a: 4, b: 9, c: null, d: 100 };
const readingOf = id => READINGS[id];

describe('fieldPoints', () => {
  it("takes each sensor of the layer's type with its value, null where it has none", () => {
    expect(fieldPoints(ORCHARD, 'Temperature', 15, 'summer', readingOf)).toEqual([
      { lon: 7.5002, lat: 46.5001, value: 4 },
      { lon: 7.5006, lat: 46.5001, value: 9 },
      { lon: 7.5003, lat: 46.5002, value: null },
    ]);
  });
});

describe('fieldPixels', () => {
  const legend = variableLegend('Temperature', { values: [4, 9] });
  const drawn = fieldPixels(ORCHARD, 'Temperature', 15, 'summer', legend, readingOf);
  const pixel = (i, j) => Array.from(drawn.pixels.slice((j * drawn.width + i) * 4, (j * drawn.width + i) * 4 + 4));

  const at = (lon, lat) => pixel(Math.floor(((lon - 7.5) / 0.001) * drawn.width), Math.floor(((46.5005 - lat) / 0.0005) * drawn.height));
  const distance = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

  it('covers the outline at half-metre pixels, opaque inside it and clear outside', () => {
    expect(drawn.bounds).toEqual([[46.5, 7.5], [46.5005, 7.501]]);
    expect(drawn.width).toBeGreaterThan(140);
    expect(drawn.height).toBeGreaterThan(100);
    expect(at(7.5002, 46.5001)[3]).toBe(255);
    expect(at(7.5009, 46.5004)[3]).toBe(0);
  });

  it("colours the field on the legend: each logger's own colour nearest it", () => {
    const [low, high] = [legend.colorScale(4).rgb(), legend.colorScale(9).rgb()];
    expect(distance(at(7.5002, 46.5001), low)).toBeLessThan(distance(at(7.5002, 46.5001), high));
    expect(distance(at(7.5006, 46.5001), high)).toBeLessThan(distance(at(7.5006, 46.5001), low));
  });

  it('is null when no sensor of the layer has a value', () => {
    expect(fieldPixels(ORCHARD, 'Moisture', 15, 'winter', legend, () => null)).toBeNull();
  });
});

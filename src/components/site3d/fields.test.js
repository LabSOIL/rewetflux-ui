import { describe, expect, it } from 'vitest';
import {
  colourLookup,
  crossSection,
  ringSection,
  hexChannels,
  depthField,
  paintField,
  readingRange,
  ringCoverage,
} from './fields';
import { siteField, siteGrid } from '../../utils/gaussianMap';

const SQUARE = [[-20, -20], [20, -20], [20, 20], [-20, 20]];
const PROBES = [
  { x: -10, y: 5, values: [100, 50, -20, -80] },
  { x: 12, y: -8, values: [300, null, 40, 10] },
  { x: 3, y: 14, values: [-150, -60, 0, 90] },
];
const GRID = { width: 16, height: 16, halfWidth: 40, halfHeight: 40 };

describe('depthField', () => {
  // An invented square field of about 75 by 55 m, with the scene's metres taken as offsets from its centre.
  const centre = [7.5, 46.5];
  const toLonLat = (x, y) => [centre[0] + x / 76500, centre[1] + y / 111200];
  const outline = [[-40, -30], [40, -30], [40, 30], [-40, 30]].map(([x, y]) => toLonLat(x, y));
  const grid = siteGrid(outline);
  const probes = PROBES.map(p => {
    const [lon, lat] = toLonLat(p.x, p.y);
    return { ...p, lon, lat };
  });

  it('is the project grid field through the readings at the depth, read in the scene metres', () => {
    const field = depthField(probes, 0, grid, toLonLat);
    const direct = siteField(grid, probes.map(p => ({ lon: p.lon, lat: p.lat, value: p.values[0] })));
    for (const [x, y] of [[0, 0], [-10, 5], [25, -20]]) expect(field(x, y)).toBe(direct(...toLonLat(x, y)));
  });

  it('stays within the readings, and leaves out a probe with none at the depth', () => {
    const field = depthField(probes, 1, grid, toLonLat);
    for (const [x, y] of [[0, 0], [-30, 25], [35, -25], [12, -8]]) {
      expect(field(x, y)).toBeGreaterThanOrEqual(-60);
      expect(field(x, y)).toBeLessThanOrEqual(50);
    }
  });

  it('is NaN outside the outline, and everywhere when no probe has a reading at the depth', () => {
    expect(depthField(probes, 0, grid, toLonLat)(80, 80)).toBeNaN();
    const none = depthField([{ ...probes[0], values: [null, null, null, null] }], 1, grid, toLonLat);
    expect(none(1, 1)).toBeNaN();
  });
});

describe('readingRange', () => {
  it('spans every reading over the probes and depths', () => {
    expect(readingRange(PROBES)).toEqual({ min: -150, max: 300 });
  });

  it('is null with no readings', () => {
    expect(readingRange([])).toBeNull();
  });
});

describe('ringCoverage and paintField', () => {
  const coverage = ringCoverage(SQUARE, GRID);
  const pixels = paintField(() => 1, coverage, GRID, () => [10, 20, 30]);
  // 16 cells over 80 m: 5 m each, cell centres from -37.5 to 37.5
  const alphaAt = (i, j) => pixels[(j * GRID.width + i) * 4 + 3];

  it('leaves the raster empty outside the ring', () => {
    expect(alphaAt(0, 0)).toBe(0);
    expect(alphaAt(15, 8)).toBe(0);
    expect(alphaAt(8, 15)).toBe(0);
  });

  it('fills the cells inside the ring with the colour of the field', () => {
    expect(alphaAt(8, 8)).toBe(255);
    expect([...pixels.slice((8 * GRID.width + 8) * 4, (8 * GRID.width + 8) * 4 + 3)]).toEqual([10, 20, 30]);
  });

  it('paints the missing colour where the field has no value', () => {
    const blank = paintField(() => NaN, coverage, GRID, () => [10, 20, 30], [1, 2, 3]);
    expect([...blank.slice(0, 3)]).toEqual([1, 2, 3]);
  });
});

describe('hexChannels', () => {
  it('reads the red, green and blue of a hex colour', () => {
    expect(hexChannels('#ff8001')).toEqual([255, 128, 1]);
  });
});

describe('colourLookup', () => {
  it('reads the ends of the range and clamps beyond them', () => {
    const colour = colourLookup(value => [value, 0, 0], 0, 255);
    expect(colour(0)).toEqual([0, 0, 0]);
    expect(colour(255)).toEqual([255, 0, 0]);
    expect(colour(-50)).toEqual([0, 0, 0]);
    expect(colour(999)).toEqual([255, 0, 0]);
  });
});

describe('crossSection', () => {
  // Three invented layers.
  const DEPTHS = [10, 20, 40];
  const fields = DEPTHS.map((depth, k) => (x, y) => x + y + k);
  const samples = crossSection({
    from: [-33, 0],
    to: [33, 0],
    count: 7,
    heightAt: (x, y) => 2 * x + y,
    fields,
    ring: SQUARE,
  });

  it('samples evenly along the line from one end to the other', () => {
    expect(samples.map(s => s.distance)).toEqual([0, 11, 22, 33, 44, 55, 66]);
    expect(samples[0].x).toBe(-33);
    expect(samples[6].x).toBe(33);
  });

  it('carries the ground height and every depth value at each sample', () => {
    expect(samples[1].ground).toBe(-44);
    expect(samples[1].values).toEqual(DEPTHS.map((_, k) => -22 + k));
  });

  it('marks the samples inside the ring', () => {
    expect(samples.map(s => s.inside)).toEqual([false, false, true, true, true, false, false]);
  });
});

describe('ringSection', () => {
  const section = ringSection({
    from: [-60, 0],
    to: [40, 0],
    count: 5,
    heightAt: x => x,
    fields: [(x, y) => x + y],
    ring: SQUARE,
  });

  it('samples only the stretch of the line inside the ring, its distances from where it enters', () => {
    expect(section.map(s => Math.round(s.x))).toEqual([-20, -10, 0, 10, 20]);
    expect(section[0].distance).toBe(0);
    expect(section[4].distance).toBeCloseTo(40, 3);
  });

  it('keeps every sample inside the ring, so the layers run its whole length', () => {
    expect(section.every(s => s.inside)).toBe(true);
  });

  it('is null for a line that misses the ring', () => {
    expect(ringSection({ from: [-60, 30], to: [60, 30], count: 5, heightAt: () => 0, fields: [], ring: SQUARE })).toBeNull();
  });
});

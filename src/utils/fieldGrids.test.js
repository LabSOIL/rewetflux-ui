import { describe, expect, it } from 'vitest';
import { fieldGrids } from './fieldGrids';
import { gaussianMap, mapGrid } from './gaussianMap';
import { toLV95 } from './lv95';

// An invented vineyard of about 150 by 110 m: two soil probes read at two depths, a canopy reading
// by its sheltered or open setting at one of them, and a probe left without a value.
const VINEYARD = {
  name: 'Vineyard',
  outline: { type: 'Polygon', coordinates: [[[7.5, 46.5], [7.502, 46.5], [7.502, 46.501], [7.5, 46.501], [7.5, 46.5]]] },
  locations: [
    { name: 'Row 1', lon: 7.5004, lat: 46.5003 },
    { name: 'Row 2', lon: 7.5016, lat: 46.5007 },
    { name: 'Row 3', lon: 7.501, lat: 46.5005 },
  ],
  values: [
    { location: 'Row 1', variable: 'redox', season: 'spring', option: 10, value: 200 },
    { location: 'Row 2', variable: 'redox', season: 'spring', option: 10, value: -100 },
    { location: 'Row 1', variable: 'redox', season: 'spring', option: 30, value: 50 },
    { location: 'Row 2', variable: 'redox', season: 'spring', option: 30, value: 20 },
    { location: 'Row 3', variable: 'redox', season: 'spring', option: 30, value: null },
    { location: 'Row 1', variable: 'co2', season: 'summer', option: 'open', value: 3 },
  ],
};

describe('fieldGrids', () => {
  const grids = fieldGrids(VINEYARD);
  const find = (variable, season, option) => grids.find(g => g.variable === variable && g.season === season && g.option === option);

  it('gives one map per variable, season and option the data holds a value at', () => {
    expect(grids.map(g => [g.variable, g.season, g.option])).toEqual([
      ['redox', 'spring', 10],
      ['redox', 'spring', 30],
      ['co2', 'summer', 'open'],
    ]);
  });

  it("holds the project grid's nodes inside the outline in Swiss metres, each with the map's value there", () => {
    const outline = VINEYARD.outline.coordinates[0].map(([lon, lat]) => toLV95(lon, lat));
    const grid = mapGrid(outline);
    const points = ['Row 1', 'Row 2'].map((name, k) => {
      const { lon, lat } = VINEYARD.locations[k];
      const [x, y] = toLV95(lon, lat);
      return { x, y, value: [200, -100][k] };
    });
    const field = gaussianMap(grid, points);
    const { rows } = find('redox', 'spring', 10);
    expect(rows).toHaveLength(grid.n);
    for (const [east, north, value] of rows.slice(0, 50)) {
      const node = Math.round((north - grid.y0) / grid.step) * grid.nx + Math.round((east - grid.x0) / grid.step);
      expect(value).toBeCloseTo(field[node], 9);
    }
  });

  it('stays within the values given, highest near the highest', () => {
    const { rows } = find('redox', 'spring', 10);
    const values = rows.map(r => r[2]);
    expect(Math.max(...values)).toBeLessThanOrEqual(200);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(-100);
    const [e1, n1] = toLV95(7.5004, 46.5003);
    const nearest = rows.reduce((a, b) => (Math.hypot(b[0] - e1, b[1] - n1) < Math.hypot(a[0] - e1, a[1] - n1) ? b : a));
    expect(nearest[2]).toBeGreaterThan(100);
  });
});

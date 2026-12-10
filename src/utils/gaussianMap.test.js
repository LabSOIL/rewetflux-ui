import { describe, expect, it } from 'vitest';
import { gaussianMap, mapGrid, mapSampler, siteField, siteGrid } from './gaussianMap';
import { toLV95 } from './lv95';

// An L-shaped meadow of invented size, in metres.
const MEADOW = [[0, 0], [40, 0], [40, 16], [18, 16], [18, 30], [0, 30]];
const POINTS = [
  { x: 6, y: 6, value: 12 },
  { x: 34, y: 8, value: 30 },
  { x: 9, y: 25, value: 18 },
];

// The method written out with a dense matrix and Gaussian elimination, for comparison.
function denseSolve(grid, points, { sigma = 5, weight = 50 } = {}) {
  const { n, cells, neighbours, x0, y0, nx, step } = grid;
  const A = Array.from({ length: n }, () => new Float64Array(n));
  const b = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) {
      const j = neighbours[4 * i + k];
      if (j >= 0) {
        A[i][j] -= 1;
        A[i][i] += 1;
      }
    }
  }
  const xy = i => [x0 + (cells[i] % nx) * step, y0 + Math.floor(cells[i] / nx) * step];
  for (const p of points) {
    const r2 = Array.from({ length: n }, (_, i) => (xy(i)[0] - p.x) ** 2 + (xy(i)[1] - p.y) ** 2);
    const take = r2.map(r => r <= (3 * sigma) ** 2);
    if (!take.some(Boolean)) take[r2.indexOf(Math.min(...r2))] = true;
    const raw = r2.map((r, i) => (take[i] ? Math.exp(-r / (2 * sigma ** 2)) : 0));
    const total = raw.reduce((s, v) => s + v, 0);
    raw.forEach((v, i) => {
      A[i][i] += (weight * v) / total;
      b[i] += (weight * v * p.value) / total;
    });
  }
  for (let c = 0; c < n; c++) {
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      if (f === 0) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const z = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * z[k];
    z[r] = s / A[r][r];
  }
  return z;
}

describe('mapGrid', () => {
  it('lays nodes every step from the buffered corner, and takes those inside the ring', () => {
    const grid = mapGrid(MEADOW, { step: 2, buffer: 12 });
    expect([grid.x0, grid.y0]).toEqual([-12, -12]);
    expect([grid.nx, grid.ny]).toEqual([33, 28]);
    const inside = ([x, y]) => grid.at[((y - grid.y0) / 2) * grid.nx + (x - grid.x0) / 2] >= 0;
    expect(inside([10, 10])).toBe(true);
    expect(inside([30, 24])).toBe(false);
    expect(inside([-4, 10])).toBe(false);
  });
});

describe('gaussianMap', () => {
  const grid = mapGrid(MEADOW, { step: 2, buffer: 12 });
  const valueAt = (z, i) => z[grid.cells[i]];

  it('solves the reflective Laplacian with the Gaussian observation weights', () => {
    const z = gaussianMap(grid, POINTS);
    const expected = denseSolve(grid, POINTS);
    for (let i = 0; i < grid.n; i++) expect(valueAt(z, i)).toBeCloseTo(expected[i], 6);
  });

  it('stays within the observed values', () => {
    const z = gaussianMap(grid, POINTS);
    for (let i = 0; i < grid.n; i++) {
      expect(valueAt(z, i)).toBeGreaterThanOrEqual(12 - 1e-9);
      expect(valueAt(z, i)).toBeLessThanOrEqual(30 + 1e-9);
    }
  });

  it('is the one value everywhere with one observation', () => {
    const z = gaussianMap(grid, [{ x: 20, y: 8, value: 7.5 }]);
    for (let i = 0; i < grid.n; i++) expect(valueAt(z, i)).toBeCloseTo(7.5, 9);
  });

  it('gives an observation beyond three sigma of every node its whole weight at the nearest node', () => {
    const far = [{ x: 70, y: 8, value: 40 }, { x: 6, y: 6, value: 10 }];
    const z = gaussianMap(grid, far);
    const expected = denseSolve(grid, far);
    for (let i = 0; i < grid.n; i++) expect(valueAt(z, i)).toBeCloseTo(expected[i], 6);
  });

  it('is NaN outside the ring, and everywhere with no observation', () => {
    const z = gaussianMap(grid, POINTS);
    expect(z[0]).toBeNaN();
    expect(Array.from(gaussianMap(grid, [])).every(Number.isNaN)).toBe(true);
    expect(Array.from(gaussianMap(grid, [{ x: 5, y: 5, value: NaN }])).every(Number.isNaN)).toBe(true);
  });
});

describe('gaussianMap solved once', () => {
  const grid = mapGrid(MEADOW, { step: 2, buffer: 12 });
  const [[x, y]] = MEADOW;

  it('returns the field already solved for the same grid and points, and solves again for others', () => {
    const first = gaussianMap(grid, [{ x: x + 20, y: y + 20, value: 3 }]);
    expect(gaussianMap(mapGrid(MEADOW, { step: 2, buffer: 12 }), [{ x: x + 20, y: y + 20, value: 3 }])).toBe(first);
    expect(gaussianMap(grid, [{ x: x + 20, y: y + 20, value: 4 }])).not.toBe(first);
  });
});

describe('mapSampler', () => {
  const grid = mapGrid(MEADOW, { step: 2, buffer: 12 });
  const z = gaussianMap(grid, POINTS);
  const at = mapSampler(grid, z);
  const node = (x, y) => z[((y - grid.y0) / 2) * grid.nx + (x - grid.x0) / 2];

  it('is the node value at a node, and between nodes the bilinear blend of them', () => {
    expect(at(10, 10)).toBeCloseTo(node(10, 10), 12);
    expect(at(11, 10)).toBeCloseTo((node(10, 10) + node(12, 10)) / 2, 12);
    expect(at(11, 11)).toBeCloseTo((node(10, 10) + node(12, 10) + node(10, 12) + node(12, 12)) / 4, 12);
  });

  it('has a value right up to the ring edge, and none well outside it', () => {
    expect(Number.isFinite(at(0.3, 15))).toBe(true);
    expect(Number.isFinite(at(39.7, 15.7))).toBe(true);
    expect(at(-9, 15)).toBeNaN();
  });
});

describe('siteField', () => {
  it('maps values given by longitude and latitude over an outline given the same way', () => {
    const corner = [7.5, 46.5];
    const outline = [[0, 0], [0.001, 0], [0.001, 0.0006], [0, 0.0006]].map(([dx, dy]) => [corner[0] + dx, corner[1] + dy]);
    const grid = siteGrid(outline);
    const field = siteField(grid, [
      { lon: 7.5002, lat: 46.5002, value: 1 },
      { lon: 7.5008, lat: 46.5004, value: 3 },
      { lon: 7.5005, lat: 46.5003, value: null },
    ]);
    const low = field(7.5002, 46.5002);
    const high = field(7.5008, 46.5004);
    expect(low).toBeGreaterThan(1);
    expect(low).toBeLessThan(2);
    expect(high).toBeGreaterThan(2);
    expect(high).toBeLessThan(3);
    expect(field(7.51, 46.51)).toBeNaN();
    expect(grid.step).toBe(2);
    expect(toLV95(...corner)[0]).toBeGreaterThan(grid.x0);
  });
});

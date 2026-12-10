import { insideRing } from '../components/site3d/geo.js';
import { toLV95 } from './lv95.js';

/*
 * The spatial interpolation of the site's values, as the project maps them: the point values of a
 * variable over a season spread onto a grid inside the site's outline and smoothed across it.
 *
 * - The grid: nodes every `step` metres in Swiss LV95, from `buffer` metres beyond the outline's
 *   bounding box, those inside the outline taken.
 * - Each value is given to the nodes within 3 sigma of it by a Gaussian footprint of width `sigma`,
 *   normalised to a total weight `weight` (to the nearest node alone when none is that close).
 * - The field z is the solution of (L + diag(w)) z = b: L the graph Laplacian joining each node to
 *   its four neighbours inside the outline, so the edges reflect (no flow across them), w the
 *   weights each node took and b the weighted values.
 *
 * Every node is thus the balance of its neighbours and the values near it, so the field stays
 * within the values given.
 */

/** The project's settings: a 2 m grid, a 12 m buffer, sigma 5 m and weight 50. */
export const MAP_SETTINGS = { step: 2, buffer: 12, sigma: 5, weight: 50 };

const OFFSETS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/**
 * The grid over a ring of [east, north] points in metres: its south-west node `x0`, `y0`, its
 * `nx` by `ny` nodes `step` apart (node k at column k % nx and row floor(k / nx), rows from the
 * south), `at[k]` the index of node k among the `n` nodes inside the ring or -1, `cells[i]` the node
 * of inside node i, and `neighbours[4 i ..]` its neighbours inside, or -1.
 */
export function mapGrid(ring, { step = MAP_SETTINGS.step, buffer = MAP_SETTINGS.buffer } = {}) {
  const xs = ring.map(([x]) => x);
  const ys = ring.map(([, y]) => y);
  const x0 = Math.min(...xs) - buffer;
  const y0 = Math.min(...ys) - buffer;
  const nx = Math.floor((Math.max(...xs) + buffer - x0) / step + 1e-9) + 1;
  const ny = Math.floor((Math.max(...ys) + buffer - y0) / step + 1e-9) + 1;
  const at = new Int32Array(nx * ny).fill(-1);
  const inside = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (insideRing([x0 + i * step, y0 + j * step], ring)) {
        at[j * nx + i] = inside.length;
        inside.push(j * nx + i);
      }
    }
  }
  const n = inside.length;
  const cells = Int32Array.from(inside);
  const neighbours = new Int32Array(4 * n).fill(-1);
  for (let u = 0; u < n; u++) {
    const i = cells[u] % nx;
    const j = Math.floor(cells[u] / nx);
    OFFSETS.forEach(([di, dj], k) => {
      const ii = i + di;
      const jj = j + dj;
      if (ii >= 0 && ii < nx && jj >= 0 && jj < ny) neighbours[4 * u + k] = at[jj * nx + ii];
    });
  }
  return { x0, y0, nx, ny, step, at, cells, n, neighbours };
}

// Solves (L + diag(w)) z = b by conjugate gradients with the diagonal as preconditioner: the matrix
// is symmetric and positive definite over every group of joined nodes that took some weight.
function solve({ n, neighbours }, w, b) {
  const diagonal = new Float64Array(n);
  for (let u = 0; u < n; u++) {
    let degree = 0;
    for (let k = 0; k < 4; k++) if (neighbours[4 * u + k] >= 0) degree++;
    diagonal[u] = degree + w[u];
  }
  const times = (p, out) => {
    for (let u = 0; u < n; u++) {
      let s = diagonal[u] * p[u];
      for (let k = 0; k < 4; k++) {
        const v = neighbours[4 * u + k];
        if (v >= 0) s -= p[v];
      }
      out[u] = s;
    }
  };
  const dot = (a, c) => {
    let s = 0;
    for (let u = 0; u < n; u++) s += a[u] * c[u];
    return s;
  };
  const x = new Float64Array(n);
  const r = Float64Array.from(b);
  const z = r.map((v, u) => (diagonal[u] > 0 ? v / diagonal[u] : 0));
  const p = Float64Array.from(z);
  const q = new Float64Array(n);
  const limit = 1e-24 * dot(b, b);
  let rz = dot(r, z);
  for (let iteration = 0; iteration < 20 * n && dot(r, r) > limit; iteration++) {
    times(p, q);
    const alpha = rz / dot(p, q);
    for (let u = 0; u < n; u++) {
      x[u] += alpha * p[u];
      r[u] -= alpha * q[u];
      z[u] = diagonal[u] > 0 ? r[u] / diagonal[u] : 0;
    }
    const next = dot(r, z);
    const beta = next / rz;
    rz = next;
    for (let u = 0; u < n; u++) p[u] = z[u] + beta * p[u];
  }
  return x;
}

// Whether each node is joined, through its neighbours, to a node that took some weight: elsewhere
// the system leaves the field undetermined.
function anchored({ n, neighbours }, w) {
  const reached = new Uint8Array(n);
  const queue = [];
  for (let u = 0; u < n; u++) {
    if (w[u] > 0) {
      reached[u] = 1;
      queue.push(u);
    }
  }
  while (queue.length) {
    const u = queue.pop();
    for (let k = 0; k < 4; k++) {
      const v = neighbours[4 * u + k];
      if (v >= 0 && !reached[v]) {
        reached[v] = 1;
        queue.push(v);
      }
    }
  }
  return reached;
}

/**
 * The field through `points` ([{ x, y, value }] in the grid's metres) over the grid: a value for
 * each node, row by row from the south, NaN outside the ring, and everywhere when no point has a
 * finite value.
 */
export function gaussianMap(grid, points, { sigma = MAP_SETTINGS.sigma, weight = MAP_SETTINGS.weight } = {}) {
  const given = points.filter(p => Number.isFinite(p.value) && Number.isFinite(p.x) && Number.isFinite(p.y));
  const key = [grid.x0, grid.y0, grid.nx, grid.ny, grid.step, grid.n, sigma, weight, ...given.flatMap(p => [p.x, p.y, p.value])].join(',');
  const known = fields.get(key);
  if (known) {
    // Most recently used last, so the oldest is the first dropped.
    fields.delete(key);
    fields.set(key, known);
    return known;
  }
  const field = solveMap(grid, given, sigma, weight);
  fields.set(key, field);
  if (fields.size > FIELDS_KEPT) fields.delete(fields.keys().next().value);
  return field;
}

// The fields solved, by grid, settings and points: the map and the scene draw the same seasons,
// and a season visited again is not solved again. The few dozen kept are a few megabytes.
const FIELDS_KEPT = 48;
const fields = new Map();

function solveMap(grid, given, sigma, weight) {
  const { n, cells, x0, y0, nx, ny, step } = grid;
  const field = new Float64Array(nx * ny).fill(NaN);
  if (!given.length || !n) return field;
  const east = Float64Array.from(cells, k => x0 + (k % nx) * step);
  const north = Float64Array.from(cells, k => y0 + Math.floor(k / nx) * step);
  const w = new Float64Array(n);
  const b = new Float64Array(n);
  const reach = (3 * sigma) ** 2;
  const r2 = new Float64Array(n);
  for (const { x, y, value } of given) {
    let nearest = 0;
    let total = 0;
    for (let u = 0; u < n; u++) {
      r2[u] = (east[u] - x) ** 2 + (north[u] - y) ** 2;
      if (r2[u] < r2[nearest]) nearest = u;
      if (r2[u] <= reach) total += Math.exp(-r2[u] / (2 * sigma ** 2));
    }
    if (total === 0) {
      w[nearest] += weight;
      b[nearest] += weight * value;
      continue;
    }
    for (let u = 0; u < n; u++) {
      if (r2[u] > reach) continue;
      const share = (weight * Math.exp(-r2[u] / (2 * sigma ** 2))) / total;
      w[u] += share;
      b[u] += share * value;
    }
  }
  const z = solve(grid, w, b);
  const reached = anchored(grid, w);
  for (let u = 0; u < n; u++) if (reached[u]) field[cells[u]] = z[u];
  return field;
}

/**
 * Reads a field at any point in the grid's metres: the bilinear blend of the nodes about it that
 * have a value; where none has, the nearest node with one within two steps, so the field reaches the
 * outline; NaN farther out.
 */
export function mapSampler({ x0, y0, nx, ny, step }, field) {
  const valueAt = (i, j) => (i >= 0 && i < nx && j >= 0 && j < ny ? field[j * nx + i] : NaN);
  return (x, y) => {
    const fx = (x - x0) / step;
    const fy = (y - y0) / step;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = fx - i;
    const ty = fy - j;
    let sum = 0;
    let weights = 0;
    for (const [di, dj, share] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]]) {
      const value = valueAt(i + di, j + dj);
      if (share > 0 && Number.isFinite(value)) {
        sum += share * value;
        weights += share;
      }
    }
    if (weights > 0) return sum / weights;
    let nearest = NaN;
    let closest = 4;
    for (let dj = -2; dj <= 3; dj++) {
      for (let di = -2; di <= 3; di++) {
        const value = valueAt(i + di, j + dj);
        const d2 = (fx - i - di) ** 2 + (fy - j - dj) ** 2;
        if (Number.isFinite(value) && d2 <= closest) {
          closest = d2;
          nearest = value;
        }
      }
    }
    return nearest;
  };
}

/** The grid over the site's outline, given as [longitude, latitude] points. */
export const siteGrid = outline => mapGrid(outline.map(([lon, lat]) => toLV95(lon, lat)));

/**
 * The field through values given at longitudes and latitudes ([{ lon, lat, value }], a value null
 * or NaN left out) over a site grid, read at any longitude and latitude: (lon, lat) => value.
 */
export function siteField(grid, points) {
  const field = gaussianMap(
    grid,
    points.filter(p => p.value != null).map(p => {
      const [x, y] = toLV95(p.lon, p.lat);
      return { x, y, value: p.value };
    }),
  );
  const at = mapSampler(grid, field);
  return (lon, lat) => at(...toLV95(lon, lat));
}

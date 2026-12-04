import { siteField } from '../../utils/gaussianMap';
import { insideRing, ringSpan } from './geo';

/**
 * The field at one depth, by the project's own interpolation (utils/gaussianMap) through the probes'
 * readings there over the site grid `grid`. `probes` are [{ lon, lat, values }] with
 * `values[depthIndex]` null where a probe has none; `toLonLat` turns the scene's metres into a
 * longitude and latitude. Returns (x, y) => value in the scene's metres; NaN outside the outline,
 * and everywhere when no probe has a reading at the depth.
 */
export function depthField(probes, depthIndex, grid, toLonLat) {
  const field = siteField(
    grid,
    probes.map(p => ({ lon: p.lon, lat: p.lat, value: p.values[depthIndex] })),
  );
  return (x, y) => field(...toLonLat(x, y));
}

/** The lowest and highest reading over every probe and depth, `{ min, max }`, or null with none. */
export function readingRange(probes) {
  const values = probes.flatMap(p => p.values).filter(Number.isFinite);
  return values.length ? { min: Math.min(...values), max: Math.max(...values) } : null;
}

/**
 * The centre of each cell of a `width` x `height` grid spanning a block of half-extents
 * `halfWidth` and `halfHeight` about the origin, row 0 at the north.
 */
const cellCentre = ({ width, height, halfWidth, halfHeight }, i, j) => [
  -halfWidth + ((i + 0.5) * 2 * halfWidth) / width,
  halfHeight - ((j + 0.5) * 2 * halfHeight) / height,
];

/** The share of each grid cell inside the ring, 0 to 255, from four sub-samples per cell. */
export function ringCoverage(ring, grid) {
  const { width, height, halfWidth, halfHeight } = grid;
  const qx = halfWidth / width / 2;
  const qy = halfHeight / height / 2;
  const coverage = new Uint8Array(width * height);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const [x, y] = cellCentre(grid, i, j);
      let inside = 0;
      for (const [sx, sy] of [[-qx, -qy], [qx, -qy], [-qx, qy], [qx, qy]]) {
        if (insideRing([x + sx, y + sy], ring)) inside++;
      }
      coverage[j * width + i] = Math.round((inside * 255) / 4);
    }
  }
  return coverage;
}

/**
 * RGBA pixels of a field over the grid, row 0 at the north: each cell coloured by
 * `colour(value)` → [r, g, b] (or `missing` where the field has no value), its alpha the cell's
 * coverage, so the raster is empty outside the ring.
 */
export function paintField(field, coverage, grid, colour, missing = [128, 128, 128]) {
  const { width, height } = grid;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const value = field(...cellCentre(grid, i, j));
      const [r, g, b] = Number.isFinite(value) ? colour(value) : missing;
      const p = (j * width + i) * 4;
      pixels[p] = r;
      pixels[p + 1] = g;
      pixels[p + 2] = b;
      pixels[p + 3] = coverage[j * width + i];
    }
  }
  return pixels;
}

/** The 0 to 255 red, green and blue channels of a six-digit hex colour. */
export const hexChannels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

/** A colour function over [min, max] read from `steps` samples of `rgbAt(value)` → [r, g, b]. */
export function colourLookup(rgbAt, min, max, steps = 256) {
  const span = max - min || 1;
  const table = Array.from({ length: steps }, (_, k) => rgbAt(min + (span * k) / (steps - 1)));
  return value => table[Math.round(Math.min(1, Math.max(0, (value - min) / span)) * (steps - 1))];
}

/**
 * Samples the line from `from` to `to` at `count` points: the distance along it, the ground
 * height, whether the point is inside the ring, and each depth field's value there.
 */
export function crossSection({ from, to, count, heightAt, fields, ring }) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return Array.from({ length: count }, (_, k) => {
    const t = k / (count - 1);
    const x = from[0] + (to[0] - from[0]) * t;
    const y = from[1] + (to[1] - from[1]) * t;
    return {
      distance: t * length,
      x,
      y,
      ground: heightAt(x, y),
      inside: insideRing([x, y], ring),
      values: fields.map(field => field(x, y)),
    };
  });
}

// How far inside the ring's crossings the stretch starts and ends, as a share of it, so its end
// samples fall inside the ring rather than on its edge.
const RING_INSET = 1e-6;

/**
 * The cross-section of the stretch of the line from `from` to `to` that lies across the ring,
 * from where it first enters to where it last leaves, at `count` points with distances from the
 * entry; null when the line misses the ring.
 */
export function ringSection({ from, to, count, heightAt, fields, ring }) {
  const span = ringSpan(ring, from, to);
  if (!span) return null;
  const inset = (span[1] - span[0]) * RING_INSET;
  const at = t => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  return crossSection({ from: at(span[0] + inset), to: at(span[1] - inset), count, heightAt, fields, ring });
}

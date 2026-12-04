import { gaussianMap, mapGrid } from './gaussianMap.js';
import { toLV95 } from './lv95.js';

/**
 * Every map the site draws, as the numbers it is drawn from: for each variable, season and option
 * (depth in cm or chamber setting) a value is given at, the field through the positions' values by
 * the project's mapping method (`gaussianMap`), read at each node of the project grid inside the
 * site's outline. `document` is the site's data, as `src/data/site.json` holds it. Each map is
 * `{ variable, season, option, rows }`, rows `[east, north, value]` in Swiss LV95 metres, from the
 * south-west, a value NaN where the map has none; in the order the data first gives them.
 */
export function fieldGrids(document) {
  const grid = mapGrid(document.outline.coordinates[0].map(([lon, lat]) => toLV95(lon, lat)));
  const at = new Map(document.locations.map(({ name, lon, lat }) => [name, toLV95(lon, lat)]));
  const maps = new Map();
  for (const { location, variable, season, option, value } of document.values) {
    const key = `${variable}|${season}|${option}`;
    if (!maps.has(key)) maps.set(key, { variable, season, option, points: [] });
    const [x, y] = at.get(location) ?? [NaN, NaN];
    if (value != null) maps.get(key).points.push({ x, y, value });
  }
  const { cells, nx, x0, y0, step } = grid;
  return [...maps.values()].map(({ variable, season, option, points }) => {
    const field = gaussianMap(grid, points);
    const rows = Array.from(cells, node => [x0 + (node % nx) * step, y0 + Math.floor(node / nx) * step, field[node]]);
    return { variable, season, option, rows };
  });
}

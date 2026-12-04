// Writes every map the site draws as the numbers it is drawn from, so the interpolation can be
// checked outside the browser: one CSV per variable, season and option (depth in cm or chamber
// setting), with columns east, north (Swiss LV95, metres) and value, a row per node of the project's
// 2 m grid inside the site's outline. The maps come from the site's own code (src/utils/fieldGrids.js,
// src/utils/gaussianMap.js) run on the site's data.
//
//     node scripts/fields.mjs [SITE_JSON] [OUT_DIR]
//
// SITE_JSON defaults to src/data/site.json and OUT_DIR to fields/.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fieldGrids } from '../src/utils/fieldGrids.js';

const [site = 'src/data/site.json', out = 'fields'] = process.argv.slice(2);
const document = JSON.parse(readFileSync(site, 'utf8'));
mkdirSync(out, { recursive: true });
for (const { variable, season, option, rows } of fieldGrids(document)) {
  const name = `${variable}_${season}_${option}.csv`;
  const lines = rows.map(([east, north, value]) => `${east.toFixed(2)},${north.toFixed(2)},${Number.isFinite(value) ? value.toPrecision(6) : ''}`);
  writeFileSync(join(out, name), ['east,north,value', ...lines].join('\n') + '\n');
  console.log(`${name}: ${rows.length} nodes`);
}

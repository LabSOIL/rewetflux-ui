import { getSeasonalAt } from '../../data';
import { PROFILE_TYPE_FOR_DATA, VARIABLE_FOR_LAYER } from '../../utils/colourMap';
import { siteField, siteGrid } from '../../utils/gaussianMap';
import { colourLookup, hexChannels, paintField, ringCoverage } from '../site3d/fields';
import { localFrame } from '../site3d/geo';

// The image's pixel on the ground, in metres: a quarter of the project grid's 2 m cell.
const PIXEL_METRES = 0.5;

const outlineKey = ring => ring.map(p => p.join(',')).join(';');

// The project grid, the image's raster grid and the outline's share of each pixel, by outline.
const layouts = new Map();
function layoutOf(ring) {
  const key = outlineKey(ring);
  if (!layouts.has(key)) {
    const lons = ring.map(([lon]) => lon);
    const lats = ring.map(([, lat]) => lat);
    const box = [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
    const frame = localFrame(box);
    const raster = {
      width: Math.max(1, Math.round((2 * frame.halfWidth) / PIXEL_METRES)),
      height: Math.max(1, Math.round((2 * frame.halfHeight) / PIXEL_METRES)),
      halfWidth: frame.halfWidth,
      halfHeight: frame.halfHeight,
    };
    layouts.set(key, {
      box,
      frame,
      raster,
      grid: siteGrid(ring),
      coverage: ringCoverage(ring.map(([lon, lat]) => frame.toLocal(lon, lat)), raster),
    });
  }
  return layouts.get(key);
}

/**
 * The points a layer's field passes through over a season: each of the area's sensors of the layer's
 * profile type, at its longitude and latitude, with its value at the option, or null.
 */
export function fieldPoints(area, layer, option, season, readingOf = getSeasonalAt) {
  const profileType = PROFILE_TYPE_FOR_DATA[layer];
  return area.sensors
    .filter(s => s.profile_type === profileType)
    .map(s => ({
      lon: s.geom['4326'].x,
      lat: s.geom['4326'].y,
      value: readingOf(s.id, VARIABLE_FOR_LAYER[layer], option, season),
    }));
}

/**
 * The RGBA pixels of a layer's field over a season, on the legend's colours, the
 * [[south, west], [north, east]] they cover and the field itself, `valueAt(lon, lat)`: rows from the
 * north, each pixel's alpha the share of it inside the area's outline. Null when no sensor has a value.
 */
export function fieldPixels(area, layer, option, season, legend, readingOf = getSeasonalAt) {
  const ring = area?.geom?.coordinates?.[0];
  if (!ring || !legend) return null;
  const points = fieldPoints(area, layer, option, season, readingOf);
  if (!points.some(p => Number.isFinite(p.value))) return null;
  const { box, frame, raster, grid, coverage } = layoutOf(ring);
  const field = siteField(grid, points);
  const colour = colourLookup(value => hexChannels(legend.colorScale(value).hex()), legend.minVal, legend.maxVal);
  const pixels = paintField((x, y) => field(...frame.toLonLat(x, y)), coverage, raster, colour);
  const [west, south, east, north] = box;
  return { pixels, width: raster.width, height: raster.height, bounds: [[south, west], [north, east]], valueAt: field };
}

// The images drawn, by area, layer, option, season and legend range.
const images = new Map();

/**
 * A layer's field over a season as a PNG data URL with the bounds it covers and the field, `{ url,
 * bounds, valueAt }`, or null when there is nothing to draw or no canvas to draw it on. Each is drawn once.
 */
export function fieldImage(area, layer, option, season, legend) {
  const key = [area?.id, layer, option, season, legend?.minVal, legend?.maxVal].join('|');
  if (images.has(key)) return images.get(key);
  const drawn = fieldPixels(area, layer, option, season, legend);
  let image = null;
  if (drawn) {
    const canvas = document.createElement('canvas');
    canvas.width = drawn.width;
    canvas.height = drawn.height;
    const context = canvas.getContext?.('2d');
    if (context) {
      context.putImageData(new ImageData(drawn.pixels, drawn.width, drawn.height), 0, 0);
      image = { url: canvas.toDataURL('image/png'), bounds: drawn.bounds, valueAt: drawn.valueAt };
    }
  }
  images.set(key, image);
  return image;
}

import elevation from './elevation.json';
import elevationImage from './elevation.webp';
import surroundings from './surroundings.json';
import terrain from './terrain.json';

/**
 * The ground of the block around the site: a swissALTI3D height grid regular in Web Mercator,
 * `{ source, bounds: [west, south, east, north], size: [columns, rows], base, heights }`, heights in
 * cm above `base` metres, rows from the north. scripts/terrain.py writes it.
 */
export const getTerrain = () => terrain;

/** The ground about 2.6 km across centred on the site, coarser, in the same shape. */
export const getSurroundings = () => surroundings;

/**
 * The site's elevation inside its outline at the 0.5 m model's own resolution, coloured and shaded
 * as the project's maps draw it: the image's URL, the [[south, west], [north, east]] it covers and
 * the lowest and highest ground in metres. scripts/terrain.py writes it.
 */
export const getSiteElevation = () => ({
  url: elevationImage,
  bounds: [
    [elevation.bounds[1], elevation.bounds[0]],
    [elevation.bounds[3], elevation.bounds[2]],
  ],
  min: elevation.min,
  max: elevation.max,
});

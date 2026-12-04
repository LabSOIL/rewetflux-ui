/**
 * Swiss LV95 (EPSG:2056) east and north in metres of a WGS84 longitude and latitude, by swisstopo's
 * published approximate formulas, which hold to about a metre across Switzerland and far closer
 * between points a few hundred metres apart.
 */
export function toLV95(lon, lat) {
  const phi = (lat * 3600 - 169028.66) / 10000;
  const lambda = (lon * 3600 - 26782.5) / 10000;
  const east =
    2600072.37 +
    211455.93 * lambda -
    10938.51 * lambda * phi -
    0.36 * lambda * phi ** 2 -
    44.54 * lambda ** 3;
  const north =
    1200147.07 +
    308807.95 * phi +
    3745.25 * lambda ** 2 +
    76.63 * phi ** 2 -
    194.56 * lambda ** 2 * phi +
    119.79 * phi ** 3;
  return [east, north];
}

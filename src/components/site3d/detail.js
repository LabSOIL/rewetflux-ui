import { metresPerPixel, zoomFor } from '../../contexts/ViewContext';

// A view's pixel may be this share of a zoom coarser than the tiles' before the next zoom is taken.
const ZOOM_SLACK = 0.05;
// A tilted view shows ground further out along its heading, by up to this many times a flat one's reach.
const TILT_REACH = 2;

/**
 * The detail tiles that suit a view, in the ground's local metres: `{ zoom, bounds }` with
 * `bounds` a [west, south, east, north] box, or null where the base is as fine as the view needs
 * or the view is wholly off the ground.
 *
 * The zoom is the coarsest whose pixel is at or under the screen's at the target, no deeper than
 * the layer's `maxZoom`. The box is the ground within the view's reach of the target, whatever
 * way it is turned, stretched for a tilt, no more than `maxPixels` across at that zoom, and
 * clamped to `ground`.
 */
export function detailView({ target, distance, polar, fov, screen, lat, ground, maxZoom, baseZoom, maxPixels }) {
  const half = Math.tan((fov / 2) * (Math.PI / 180)) * distance;
  const zoom = Math.min(maxZoom, Math.ceil(zoomFor((2 * half) / screen.height, lat) - ZOOM_SLACK));
  if (zoom <= baseZoom) return null;
  const reach = Math.hypot(half, (half * screen.width) / screen.height) * Math.min(1 / Math.cos(polar), TILT_REACH);
  const reachable = Math.min(reach, (maxPixels / 2) * metresPerPixel(zoom, lat));
  const [e, n] = target;
  const bounds = [
    Math.max(ground[0], e - reachable),
    Math.max(ground[1], n - reachable),
    Math.min(ground[2], e + reachable),
    Math.min(ground[3], n + reachable),
  ];
  return bounds[0] < bounds[2] && bounds[1] < bounds[3] ? { zoom, bounds } : null;
}

/** Whether the detail that suits a view differs from the one shown: another zoom, or ground the shown box lacks. */
export function needsDetail(shown, wanted) {
  if (!shown || !wanted) return shown !== wanted;
  const [w, s, e, n] = shown.bounds;
  const [ww, ws, we, wn] = wanted.bounds;
  return shown.zoom !== wanted.zoom || ww < w || ws < s || we > e || wn > n;
}

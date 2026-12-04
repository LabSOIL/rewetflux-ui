import { theme } from '../../theme';

// The site's polygon and its sensors' markers as the 2D map draws them. The 3D scene, standing in
// for the map while its layers are off, draws them from these same values, so nothing changes as
// one view hands over to the other.

/** The polygon's outline width in pixels, and its fill's opacity over the basemap. */
export const AREA_STROKE_PIXELS = 3;
export const AREA_FILL_OPACITY = 0.25;

/** The polygon's colour: the selected area's when it is the one shown, else the default. */
export const areaColour = (active, defaultColour = theme.noData) => (active ? theme.selectedArea : defaultColour);

/** The polygon's path options on the 2D map. */
export const areaPathOptions = colour => ({
  color: colour,
  weight: AREA_STROKE_PIXELS,
  opacity: 1,
  fillColor: colour,
  fillOpacity: AREA_FILL_OPACITY,
});

/**
 * A sensor marker's radius and ring in pixels: its value's colour inside a white ring, and a thin
 * dark edge outside the ring, so it reads over the basemap and over a field of the same colours.
 */
export const MARKER_RADIUS = 8;
export const MARKER_STROKE_PIXELS = 3;
export const MARKER_EDGE_PIXELS = 1.5;

/** The marker's outer radius on screen: its radius, half its ring and its edge. */
export const MARKER_OUTER_PIXELS = MARKER_RADIUS + MARKER_STROKE_PIXELS / 2 + MARKER_EDGE_PIXELS;

/** The radius of a marker's coloured fill inside its ring, in pixels. */
export const MARKER_FILL_PIXELS = MARKER_RADIUS - MARKER_STROKE_PIXELS / 2;

/** A sensor marker's path options on the 2D map: its value's colour in the white ring. */
export const markerPathOptions = colour => ({
  color: theme.markerRing,
  weight: MARKER_STROKE_PIXELS,
  opacity: 1,
  fillColor: colour,
  fillOpacity: 1,
});

/** The path options of the dark edge drawn under a marker, a stroke just outside its ring. */
export const markerEdgeOptions = () => ({
  color: theme.markerEdge,
  weight: MARKER_STROKE_PIXELS + 2 * MARKER_EDGE_PIXELS,
  opacity: 0.8,
  fill: false,
  interactive: false,
});

/** How far above a marker's centre its hover label sits, in pixels. */
export const MARKER_TOOLTIP_OFFSET = MARKER_RADIUS;

// The tower is drawn full size from this zoom in, and halves with each zoom level out, as the
// ground under it does, to no less than a quarter; further out than the last zoom, where the site
// is a few pixels across, it is not drawn.
const TOWER_FULL_ZOOM = 17;
const TOWER_SMALLEST = 0.25;
const TOWER_LAST_ZOOM = 13;

/** The tower icon's scale at a map zoom: 1 from the full zoom in, halving per level out to a quarter, null once hidden. */
export function towerScale(zoom) {
  if (zoom < TOWER_LAST_ZOOM) return null;
  return Math.max(TOWER_SMALLEST, Math.min(1, 2 ** (zoom - TOWER_FULL_ZOOM)));
}

/** The scale bar's longest width in pixels. */
export const SCALE_MAX_WIDTH = 250;

// The round length at or under a length, 1, 2, 3 or 5 times a power of ten, as the map's scale bar takes.
const roundLength = metres => {
  const power = 10 ** (`${Math.floor(metres)}`.length - 1);
  const d = metres / power;
  return power * (d >= 10 ? 10 : d >= 5 ? 5 : d >= 3 ? 3 : d >= 2 ? 2 : 1);
};

/** The metric scale bar for a ground resolution: its width in pixels and its label, as the map draws it. */
export function scaleBar(metresPerPixel, maxWidth = SCALE_MAX_WIDTH) {
  const maxMetres = metresPerPixel * maxWidth;
  const metres = roundLength(maxMetres);
  return {
    width: Math.round((maxWidth * metres) / maxMetres),
    label: metres < 1000 ? `${metres} m` : `${metres / 1000} km`,
  };
}

import L from 'leaflet';
import { SWITZERLAND_BOUNDS } from './basemap';
import { isPhone } from '../../utils/phone';

const FIT_PADDING = [20, 20];
const COVERAGE_MARGIN = 0.02;
// Space in px kept between a view's edge and a panel that reaches into the map from that edge.
const PANEL_CLEARANCE = 10;
// On the phone layout, the padding at each side of a view where no panel reaches in, as a share of
// its width: room enough that the site opens with some of its surroundings about it.
const PHONE_SIDE_SHARE = 0.15;
// On the phone layout, the band under the top bar the legend takes, in px, which the site opens below.
const PHONE_LEGEND_ROOM = 80;

// A panel's box, or null when it is not in the page or not drawn (hidden, or empty, has no size).
function drawn(panel) {
  const box = panel?.getBoundingClientRect();
  return box && box.width > 0 && box.height > 0 ? box : null;
}

/**
 * How far the panels reach into the map from its right and bottom edges, in px: the map card
 * at the top right, and at the bottom the higher of the season bar and the basemap switcher. Read from the drawn panels; a panel that is not drawn reaches zero.
 */
export function panelReach(map) {
  const container = map.getContainer();
  const edge = container.getBoundingClientRect();
  const view = container.closest('.map-view');
  const card = drawn(container.querySelector('.map-card'));
  const tops = [
    container.closest('.App')?.querySelector('.bottom-bar'),
    view?.querySelector('.map-basemap'),
  ]
    .map(drawn)
    .filter(Boolean)
    .map(box => box.top);
  return {
    right: card ? Math.max(0, edge.right - card.left) : 0,
    bottom: tops.length ? Math.max(0, edge.bottom - Math.min(...tops)) : 0,
  };
}

/**
 * On the phone layout, how far the bars over `element` reach into it, `{ top, bottom }` in px: the
 * top bar from the `--phone-top` the app sets, the season bar and the controls above it from its
 * `--phone-bottom`, both measured from the app's edges. Without `--phone-bottom` the season bar's
 * drawn top stands in; without `--phone-top`, nothing reaches in from the top.
 */
export function phoneInsets(element) {
  const box = element.getBoundingClientRect();
  const app = element.closest('.App');
  if (!app) return { top: 0, bottom: 0 };
  const style = getComputedStyle(app);
  const read = name => {
    const value = parseFloat(style.getPropertyValue(name));
    return Number.isFinite(value) ? value : null;
  };
  const edges = app.getBoundingClientRect();
  const phoneTop = read('--phone-top');
  const phoneBottom = read('--phone-bottom');
  const bar = drawn(app.querySelector('.bottom-bar'));
  const barTop = phoneBottom != null ? edges.bottom - phoneBottom : bar?.top ?? box.bottom;
  return {
    top: Math.max(0, edges.top + (phoneTop ?? 0) - box.top),
    bottom: Math.max(0, box.bottom - barTop),
  };
}

/** The panels' reach into the map as `panelReach` gives it, or on the phone layout the bars' (`phoneInsets`). */
export function openingReach(map) {
  if (!isPhone()) return panelReach(map);
  return { right: 0, width: map.getContainer().clientWidth, ...phoneInsets(map.getContainer()) };
}

/**
 * The Leaflet padding that keeps a view's content clear of the panels in `reach`; a reach with a
 * `top`, the phone layout's, keeps it between the bars at the top and the bottom.
 */
export function clearOfPanels(reach) {
  if (reach.top != null) {
    return {
      paddingTopLeft: [PHONE_SIDE_SHARE * (reach.width ?? 0), reach.top + PHONE_LEGEND_ROOM + PANEL_CLEARANCE],
      paddingBottomRight: [PHONE_SIDE_SHARE * (reach.width ?? 0) + reach.right, reach.bottom + PANEL_CLEARANCE],
    };
  }
  return {
    padding: FIT_PADDING,
    paddingBottomRight: [reach.right + PANEL_CLEARANCE, reach.bottom + PANEL_CLEARANCE],
  };
}

/**
 * Opens a map on a site extent ([[south, west], [north, east]]): fits the extent without
 * animation, clear of the panels in `reach`, bounds panning to Switzerland, the swisstopo
 * coverage, padded by a small margin, and sets the minimum zoom to the zoom at which all of
 * Switzerland fits, so the map can zoom out to the country but no further.
 */
export function applySiteOpeningView(map, siteExtent, reach) {
  fitting(map, reach, () => map.fitBounds(L.latLngBounds(siteExtent), { animate: false, ...clearOfPanels(reach) }));
  const coverage = L.latLngBounds(SWITZERLAND_BOUNDS);
  map.setMaxBounds(coverage.pad(COVERAGE_MARGIN));
  map.setMinZoom(map.getBoundsZoom(coverage, false, FIT_PADDING));
}

/** Flies the map to `bounds` for one-second animation, clear of the panels as they are now drawn. */
export function flyToClearOfPanels(map, bounds) {
  const reach = openingReach(map);
  fitting(map, reach, () => map.flyToBounds(bounds, { duration: 1, ...clearOfPanels(reach) }));
}

// Runs a fit of the site; on the phone layout (a reach with a `top`) at a fractional zoom, as on a
// narrow screen a whole zoom level either side is twice or half the site.
function fitting(map, reach, fit) {
  const { zoomSnap } = map.options;
  if (reach.top != null) map.options.zoomSnap = 0;
  try {
    fit();
  } finally {
    map.options.zoomSnap = zoomSnap;
  }
}

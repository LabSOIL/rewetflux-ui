import L from 'leaflet';

// The map page tells the card growing into it where the site sits once the map has framed it, and
// when the map (or the scene over it) has drawn, so the card can land on the site and fade into it.
const FRAMED = 'site-map-framed';
const DRAWN = 'site-map-drawn';

/** The box `extent` ([[south, west], [north, east]]) takes on screen in `map`, in viewport px. */
export function boxOf(map, extent) {
  const container = map.getContainer().getBoundingClientRect();
  const bounds = L.latLngBounds(extent);
  const nw = map.latLngToContainerPoint(bounds.getNorthWest());
  const se = map.latLngToContainerPoint(bounds.getSouthEast());
  return { left: container.left + nw.x, top: container.top + nw.y, width: se.x - nw.x, height: se.y - nw.y };
}

/** Says where the map has framed the site, a box as `boxOf` gives it. */
export const announceFramed = box => window.dispatchEvent(new CustomEvent(FRAMED, { detail: box }));

/** Says the map, or the scene over it, has drawn, with where the site sits now, a box as `boxOf` gives it. */
export const announceDrawn = box => window.dispatchEvent(new CustomEvent(DRAWN, { detail: box }));

// The next event of `name`'s detail, or null after `timeout` ms without one.
function next(name, timeout) {
  return new Promise(resolve => {
    const done = detail => {
      clearTimeout(timer);
      window.removeEventListener(name, heard);
      resolve(detail);
    };
    const heard = event => done(event.detail ?? true);
    const timer = setTimeout(() => done(null), timeout);
    window.addEventListener(name, heard);
  });
}

/** The site's box once the map frames it, or null after `timeout` ms. */
export const whenFramed = timeout => next(FRAMED, timeout);

/** The site's box once the map has drawn, or null after `timeout` ms. */
export const whenDrawn = timeout => next(DRAWN, timeout);

/**
 * The transform, with its origin at an element's top left, that carries the box `site`, in the
 * element's own px from that corner, onto the box `target` on screen, for an element whose top left
 * sits at `at` ({ left, top }) untransformed; scaled the same both ways so nothing in it stretches.
 */
export function landingTransform(at, site, target) {
  const scale = target.width / site.width;
  const x = target.left - at.left - site.left * scale;
  const y = target.top - at.top - site.top * scale;
  return `translate(${x}px, ${y}px) scale(${scale})`;
}

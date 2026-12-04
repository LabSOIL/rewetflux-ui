import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import { MARKER_OUTER_PIXELS, MARKER_TOOLTIP_OFFSET } from './mapStyle';
import { usePhone } from '../../utils/phone';

// How near a tap must land to a marker's edge, in px, to read it: a fingertip's target 44px across or more.
export const TAP_REACH = 22 - MARKER_OUTER_PIXELS;
// ...and to the tower's foot, which its icon stands over.
export const TOWER_TAP_REACH = 30;

/**
 * The nearest of `targets`, each `{ at: [x, y], reach }` in px, whose reach takes in `point`, or
 * -1 for none: the index of the one with the least distance past its reach.
 */
export function nearestWithin(targets, point) {
  let best = -1;
  let bestGap = Infinity;
  targets.forEach(({ at, reach }, k) => {
    const gap = Math.hypot(at[0] - point[0], at[1] - point[1]) - reach;
    if (gap <= 0 && gap < bestGap) {
      best = k;
      bestGap = gap;
    }
  });
  return best;
}

// The field's tooltip, as the hover and the tap both show it.
const fieldTip = () => L.tooltip({ direction: 'top', offset: [0, -MARKER_TOOLTIP_OFFSET], className: 'field-tooltip' });

/**
 * Reads the interpolated field under the pointer, as the 3D view reads its slices: a tooltip with
 * `label(value)` follows the pointer inside the outline, and gives way to a point's own tooltip over
 * a point. `points` are the shown points' [lat, lng]. On the phone layout a tap reads instead (`TapReading`).
 */
export default function FieldHover({ valueAt, label, points }) {
  const map = useMap();
  const phone = usePhone();
  useEffect(() => {
    if (!valueAt || phone) return undefined;
    const tip = fieldTip();
    const overPoint = containerPoint =>
      points.some(p => map.latLngToContainerPoint(p).distanceTo(containerPoint) <= MARKER_OUTER_PIXELS);
    const move = event => {
      const value = valueAt(event.latlng.lng, event.latlng.lat);
      const text = Number.isFinite(value) && !overPoint(event.containerPoint) ? label(value) : null;
      if (!text) {
        tip.remove();
        return;
      }
      tip.setLatLng(event.latlng).setContent(text);
      if (!map.hasLayer(tip)) tip.addTo(map);
    };
    const leave = () => tip.remove();
    map.on('mousemove', move);
    map.on('mouseout', leave);
    return () => {
      map.off('mousemove', move);
      map.off('mouseout', leave);
      tip.remove();
    };
  }, [map, valueAt, label, points, phone]);
  return null;
}

/**
 * On the phone layout, a tap reads what the mouse hover reads: the label of the point or the
 * tower within a fingertip of the tap, else the field's value under it (`valueAt` and `label`,
 * when a field shows), and keeps it until the next tap, which reads anew or, on nothing, clears it.
 */
export function TapReading({ valueAt = null, label = null }) {
  const map = useMap();
  const phone = usePhone();
  useEffect(() => {
    if (!phone) return undefined;
    const tip = fieldTip();
    let opened = null;
    const clear = () => {
      tip.remove();
      opened?.closeTooltip();
      opened = null;
    };
    const tap = event => {
      const layers = [];
      map.eachLayer(layer => {
        if (layer.getTooltip?.() && !layer.getTooltip().options.permanent && layer.getLatLng) layers.push(layer);
      });
      const targets = layers.map(layer => ({
        at: map.latLngToContainerPoint(layer.getLatLng()),
        reach: layer instanceof L.CircleMarker ? layer.getRadius() + TAP_REACH : TOWER_TAP_REACH,
      }));
      const hit = nearestWithin(
        targets.map(({ at, reach }) => ({ at: [at.x, at.y], reach })),
        [event.containerPoint.x, event.containerPoint.y],
      );
      clear();
      if (hit >= 0) {
        opened = layers[hit];
        opened.openTooltip();
        return;
      }
      const value = valueAt?.(event.latlng.lng, event.latlng.lat);
      const text = Number.isFinite(value) ? label?.(value) : null;
      if (text) tip.setLatLng(event.latlng).setContent(text).addTo(map);
    };
    map.on('click', tap);
    return () => {
      map.off('click', tap);
      clear();
    };
  }, [map, valueAt, label, phone]);
  return null;
}

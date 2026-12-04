import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import { MARKER_OUTER_PIXELS, MARKER_TOOLTIP_OFFSET } from './mapStyle';

/**
 * Reads the interpolated field under the pointer, as the 3D view reads its slices: a tooltip with
 * `label(value)` follows the pointer inside the outline, and gives way to a point's own tooltip over
 * a point. `points` are the shown points' [lat, lng].
 */
export default function FieldHover({ valueAt, label, points }) {
  const map = useMap();
  useEffect(() => {
    if (!valueAt) return undefined;
    const tip = L.tooltip({ direction: 'top', offset: [0, -MARKER_TOOLTIP_OFFSET], className: 'field-tooltip' });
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
  }, [map, valueAt, label, points]);
  return null;
}

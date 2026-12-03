import { useMemo, useState } from 'react';
import L from 'leaflet';
import { Marker, Tooltip, useMapEvents } from 'react-leaflet';
import { getArea, getTower } from '../../data';
import { getTowerIcon } from '../../data/tower';
import { theme } from '../../theme';
import { innerLonLat } from '../site3d/geo';
import { towerScale } from './mapStyle';

const layout = getTowerIcon();


// The tower drawn from its 3D model at a scale, its foot on the spot and a light halo so it reads on any basemap.
const iconAt = scale => {
  const [width, height] = layout.size.map(v => v * scale);
  return L.divIcon({
    className: 'tower-marker',
    html: `<img src="${layout.url}" width="${width}" height="${height}" alt="" style="filter: drop-shadow(0 0 1px ${theme.white}) drop-shadow(0 0 1px ${theme.white})">`,
    iconSize: [width, height],
    iconAnchor: layout.anchor.map(v => v * scale),
  });
};

const ring = getArea()?.geom?.coordinates?.[0];
// Where the data places the tower, else a point inside the site's polygon near its centre.
const spot = getTower() ?? (ring && innerLonLat(ring));

/** The site's tower on the map, where the 3D view stands it, shrinking as the map zooms out. */
export default function TowerMarker() {
  const map = useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const [zoom, setZoom] = useState(() => map.getZoom());
  const scale = towerScale(zoom);
  const icon = useMemo(() => (scale ? iconAt(scale) : null), [scale]);
  if (!spot || !icon) return null;
  return (
    <Marker position={[spot[1], spot[0]]} icon={icon} keyboard={false}>
      <Tooltip direction="top" offset={[0, -layout.anchor[1] * scale]}>
        Tower
      </Tooltip>
    </Marker>
  );
}

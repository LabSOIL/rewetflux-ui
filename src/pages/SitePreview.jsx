import { CircleMarker, MapContainer, Polygon, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import { BASEMAP_LAYERS, tileOptions } from '../components/maps/basemap';
import { getArea } from '../data';
import { siteView } from '../utils/siteView';
import { theme } from '../theme';

const AREA = getArea();
const SITE = siteView(AREA.geom);
const BASEMAP = BASEMAP_LAYERS.find(layer => layer.id === 'aerial');

// One marker per position: a sensor appears once for each of its profile types.
const POSITIONS = [...new Map(AREA.sensors.map(s => [s.id, s.geom['4326']])).values()];

// The site outline in Leaflet's [lat, lng] order.
const OUTLINE = AREA.geom.coordinates.map(ring => ring.map(([lng, lat]) => [lat, lng]));

// The preview's map while it is drawn, to read where the site sits in it.
let previewMap = null;

/**
 * The box the site's extent takes in the preview, in the px of `card` (which holds it) from its top
 * left, untransformed: read through the preview's own map, so a transform on the card (its hover
 * scale) does not count. Null with no preview drawn.
 */
export function previewSiteBox(card) {
  if (!previewMap) return null;
  const cardBox = card.getBoundingClientRect();
  const scale = cardBox.width / card.offsetWidth || 1;
  // The map's own px are untransformed; only where its container sits in the card is on screen.
  const container = previewMap.getContainer().getBoundingClientRect();
  const bounds = L.latLngBounds(SITE.extent);
  const nw = previewMap.latLngToContainerPoint(bounds.getNorthWest());
  const se = previewMap.latLngToContainerPoint(bounds.getSouthEast());
  return {
    left: (container.left - cardBox.left) / scale + nw.x,
    top: (container.top - cardBox.top) / scale + nw.y,
    width: se.x - nw.x,
    height: se.y - nw.y,
  };
}

/** A still view of the site map: the aerial basemap, the site outline and the positions, fitted to the site. */
export default function SitePreview() {
  return (
    <MapContainer
      ref={map => {
        previewMap = map;
      }}
      bounds={SITE.extent}
      boundsOptions={{ padding: [24, 24] }}
      style={{ width: '100%', height: '100%' }}
      zoomControl={false}
      attributionControl={false}
      dragging={false}
      scrollWheelZoom={false}
      doubleClickZoom={false}
      touchZoom={false}
      boxZoom={false}
      keyboard={false}
    >
      <TileLayer {...tileOptions(BASEMAP)} opacity={1} />
      <Polygon
        positions={OUTLINE}
        pathOptions={{
          color: theme.selectedArea,
          weight: 2,
          fillOpacity: 0.08,
        }}
        interactive={false}
      />
      {POSITIONS.map(({ x, y }) => (
        <CircleMarker
          key={`${x},${y}`}
          center={[y, x]}
          radius={4}
          pathOptions={{
            color: theme.white,
            weight: 1.5,
            fillColor: theme.accent,
            fillOpacity: 1,
          }}
          interactive={false}
        />
      ))}
    </MapContainer>
  );
}

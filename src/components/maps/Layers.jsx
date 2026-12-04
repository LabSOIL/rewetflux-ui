import React from 'react';
import { ImageOverlay, Pane, TileLayer } from 'react-leaflet';
import { getArea } from '../../data';
import { useHoverPopup } from '../../utils/hoverPopup';
import { mercator } from '../site3d/geo';
import { BASEMAP_LAYERS, DEFAULT_BASEMAP_ID, baseLayers, thumbnailTiles, tileOptions } from './basemap';

export { DEFAULT_BASEMAP_ID };

// The thumbnails show each layer's own tiles around the middle of the site, at half their size so
// they stay sharp on high-density screens; the tiles fill the switcher.
const THUMBNAIL = { zoom: 16, scale: 0.5, width: 72, height: 72 };

function siteCentre() {
  const ring = getArea()?.geom?.coordinates?.[0];
  if (!ring) return [0, 0];
  const points = ring.map(([lon, lat]) => mercator(lon, lat));
  const middle = axis => (Math.min(...points.map(p => p[axis])) + Math.max(...points.map(p => p[axis]))) / 2;
  return [middle(0), middle(1)];
}

/** The background of a layer's thumbnail: its tiles, each placed from the thumbnail's centre. */
function thumbnailStyle(layer, centre) {
  const tiles = thumbnailTiles(layer, centre, THUMBNAIL);
  return {
    backgroundImage: tiles.map(t => `url("${t.url}")`).join(', '),
    backgroundPosition: tiles.map(t => `calc(50% + ${t.dx + t.size / 2}px) calc(50% + ${t.dy + t.size / 2}px)`).join(', '),
    backgroundSize: tiles.map(t => `${t.size}px ${t.size}px`).join(', '),
    backgroundRepeat: 'no-repeat',
  };
}

const CENTRE = siteCentre();
const THUMBNAILS = Object.fromEntries(BASEMAP_LAYERS.map(layer => [layer.id, thumbnailStyle(layer, CENTRE)]));

// A layer's tiles darkened to its brightness, as the scene draws them.
const shaded = layer =>
    layer.brightness == null
        ? undefined
        : { add: event => (event.target.getContainer().style.filter = `brightness(${layer.brightness})`) };

/** The tile layer of the chosen base, and the site's elevation over it where the base draws it. */
export const BaseLayers = ({ baseId, variableShown }) => (
    <>
        {/* The site's elevation: over the tiles, under the interpolated field. */}
        <Pane name="elevationPane" style={{ zIndex: 300 }} />
        {baseLayers(baseId, variableShown).map(layer => (
            <React.Fragment key={layer.id}>
                <TileLayer {...tileOptions(layer)} eventHandlers={shaded(layer)} />
                {layer.site && <ImageOverlay url={layer.site.url} bounds={layer.site.bounds} pane="elevationPane" />}
            </React.Fragment>
        ))}
    </>
);

/** A basemap's tile: its thumbnail over the site, named across its foot. */
const BaseTile = ({ layer }) => (
    <>
        <span className="map-basemap-thumbnail" style={THUMBNAILS[layer.id]} aria-hidden="true" />
        <span className="map-basemap-name">{layer.name}</span>
    </>
);

/**
 * The basemap switcher: the tile of the base in use, with the other bases folded behind it. They
 * fold out to its right as soon as a mouse is on it, or on a tap or a key, and stay out while the
 * pointer strays briefly; choosing one shows it and folds them back.
 */
export function BaseSwitcher({ baseId, onBase }) {
    const popup = useHoverPopup();
    const current = BASEMAP_LAYERS.find(layer => layer.id === baseId) ?? BASEMAP_LAYERS[0];
    const others = BASEMAP_LAYERS.filter(layer => layer !== current);
    return (
        <div className={`map-basemap${popup.open ? ' open' : ''}`}>
            <button
                type="button"
                {...popup.triggerProps}
                className="map-basemap-tile map-basemap-current"
                aria-label={`Basemap: ${current.name}`}
                title="Choose the basemap"
            >
                <BaseTile layer={current} />
            </button>
            <div {...popup.popupProps} className="map-basemap-options" role="group" aria-label="Basemaps" aria-hidden={!popup.open}>
                {others.map((layer, i) => (
                    <button
                        key={layer.id}
                        type="button"
                        className="map-basemap-tile map-basemap-option"
                        style={{ '--fold': i + 1 }}
                        tabIndex={popup.open ? 0 : -1}
                        onClick={() => {
                            onBase(layer.id);
                            popup.close();
                        }}
                        aria-label={`${layer.name} basemap`}
                        title={`Show the ${layer.name} basemap`}
                    >
                        <BaseTile layer={layer} />
                    </button>
                ))}
            </div>
        </div>
    );
}

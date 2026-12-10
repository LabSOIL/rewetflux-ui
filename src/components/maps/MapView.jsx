import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Pane, ScaleControl, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { CatchmentLayers } from './Catchment';
import { BaseLayers, BaseSwitcher, DEFAULT_BASEMAP_ID } from './Layers';
import ViewControls from './ViewControls';
import { MAX_ZOOM, washesSite } from './basemap';
import { applySiteOpeningView, openingReach } from './siteOpeningView';
import { REOPEN_MARGIN, mercator, withinGround } from '../site3d/geo';
import { mapViewOf, useView, zoomFor } from '../../contexts/ViewContext';
import { PHONE_SCALE_MAX_WIDTH, SCALE_MAX_WIDTH, areaColour } from './mapStyle';
import { usePhone } from '../../utils/phone';
import { announceDrawn, announceFramed, boxOf } from '../../pages/handoff';
import './MapView.css';

const Site3D = lazy(() => import('../site3d/Site3D'));

/**
 * Keeps the map when the 3D scene fails to open, as where the browser hands out no WebGL context:
 * the scene's error closes it, `onFail`, and the map stays in its place.
 */
export class SceneBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.warn('The 3D view could not open; the map stays.', error);
    this.props.onFail?.();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// How long the note that the 3D view cannot open stays.
const NO_3D_MS = 4000;

/** Says, for a while, that the 3D view cannot open on this device, when something asked for it. */
export function No3DNote({ shown, onDone }) {
  useEffect(() => {
    if (!shown) return undefined;
    const timer = setTimeout(onDone, NO_3D_MS);
    return () => clearTimeout(timer);
  }, [shown, onDone]);
  if (!shown) return null;
  return (
    <div
      role="status"
      className="map-no-3d"
      style={{
        position: 'absolute',
        top: 'calc(var(--phone-top, 0px) + 50%)',
        left: '50%',
        zIndex: 1100,
        transform: 'translate(-50%, -50%)',
        maxWidth: 'calc(100% - 32px)',
        padding: '8px 12px',
        borderRadius: 'var(--radius)',
        background: 'var(--panel)',
        boxShadow: 'var(--shadow-panel)',
        color: 'var(--text-strong)',
        fontSize: 'var(--font-size)',
        textAlign: 'center',
        pointerEvents: 'none',
      }}
    >
      The 3D view is not supported on this device; the map stays in 2D.
    </div>
  );
}

// How long the map sits idle before the 3D view's code and imagery load in the background.
const PREPARE_AFTER_MS = 1500;

// Once the map is idle, the 3D view's code, site model and imagery load, so it opens at once.
function Prepare3D() {
  const view = useView();
  const baseId = view?.baseId;
  const ground = view?.ground;
  useEffect(() => {
    if (!baseId || typeof window.WebGLRenderingContext === 'undefined') return undefined;
    const timer = setTimeout(() => {
      import('../site3d/Site3D').then(site => {
        site.prepare(baseId);
        if (ground) ground.current = site.groundBounds();
      });
    }, PREPARE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [baseId, ground]);
  return null;
}

// Lets the view context read the map's view, so the 3D layers open from where the map is.
function RegisterMap() {
  const map = useMap();
  const registerMap = useView()?.registerMap;
  useEffect(() => {
    registerMap?.(() => mapViewOf(map));
  }, [map, registerMap]);
  return null;
}

// Whether the map's bounds lie within the scene's ground by the reopening margin, both in Web Mercator.
const boundsWithinGround = (map, ground) => {
  const bounds = map.getBounds();
  const [west, south] = mercator(bounds.getWest(), bounds.getSouth());
  const [east, north] = mercator(bounds.getEast(), bounds.getNorth());
  return withinGround([west, south, east, north], ground, REOPEN_MARGIN);
};

// As the 3D scene hands back, the map takes over where it looked: the same centre, at the same
// scale, with a fractional zoom so the wheel carries on from there.
function ReturnView() {
  const map = useMap();
  const returnTo = useView()?.returnTo;
  useEffect(() => {
    if (!returnTo) return;
    const { lon, lat, metresPerPixel } = returnTo;
    const { zoomSnap } = map.options;
    map.options.zoomSnap = 0;
    map.setView([lat, lon], zoomFor(metresPerPixel, lat), { animate: false });
    map.options.zoomSnap = zoomSnap;
  }, [map, returnTo]);
  return null;
}

// After the scene handed over past its ground, zooming the map in until its view lies well within
// that ground opens the scene again. The reopening margin is wider than the leaving one, so a view
// at the point of handing over does not hand straight back.
function ReopenScene() {
  const map = useMap();
  const view = useView();
  const { open3D, leftPast, ground, mode } = view ?? {};
  useEffect(() => {
    if (!open3D || mode !== '2d') return undefined;
    let zoom = map.getZoom();
    const onZoomEnd = () => {
      const previous = zoom;
      zoom = map.getZoom();
      if (zoom <= previous || !leftPast.current || !ground.current) return;
      if (boundsWithinGround(map, ground.current)) open3D(mapViewOf(map));
    };
    map.on('zoomend', onZoomEnd);
    return () => {
      map.off('zoomend', onZoomEnd);
    };
  }, [map, open3D, leftPast, ground, mode]);
  return null;
}

// Tells a card flying in from the landing page where the map framed the site, and when the map, or
// the scene over it, has drawn: the scene once it shows, the map once its tiles load.
const DRAWN_FALLBACK_MS = 1500;
function HandOff({ extent }) {
  const map = useMap();
  const view = useView();
  const framed = useRef(false);
  useEffect(() => {
    if (framed.current) return;
    framed.current = true;
    announceFramed(boxOf(map, extent));
  }, [map, extent]);
  const scene = view?.mode === '3d';
  const shown = Boolean(view?.shown);
  useEffect(() => {
    if (scene && !shown) return undefined;
    const drawn = () => announceDrawn(boxOf(map, extent));
    // The scene counts as shown once it has faded in over the map.
    if (scene) {
      drawn();
      return undefined;
    }
    const tiles = [];
    map.eachLayer(layer => layer instanceof L.TileLayer && tiles.push(layer));
    tiles.forEach(layer => layer.once('load', drawn));
    const timer = setTimeout(drawn, DRAWN_FALLBACK_MS);
    return () => {
      clearTimeout(timer);
      tiles.forEach(layer => layer.off('load', drawn));
    };
  }, [map, extent, scene, shown]);
  return null;
}

function SiteOpeningView({ extent }) {
  const map = useMap();
  useEffect(() => {
    applySiteOpeningView(map, extent, openingReach(map));
  }, [map, extent]);
  return null;
}

export default function MapView({
  areas,
  activeAreaId,
  selectedData,
  selectArea,
  setShouldRecenter,
  shouldRecenter,
  extent,
  centroid,
  defaultColour,
  depth,
  season,
  redoxMin,
  redoxMax,
}) {
  const view = useView();
  const phone = usePhone();
  // The basemap is the view's, shared with the 3D scene, when there is one.
  const [ownBaseId, setOwnBaseId] = useState(DEFAULT_BASEMAP_ID);
  const baseId = view?.baseId ?? ownBaseId;
  const setBaseId = view?.setBaseId ?? setOwnBaseId;
  const [map, setMap] = useState(null);
  // Stable, so the recentring effect runs on the signal alone and not on every render.
  const recenterHandled = useCallback(() => setShouldRecenter(false), [setShouldRecenter]);
  // Opening straight into the scene, the map stays hidden until the scene shows, so only one of
  // the two is ever seen loading; from the map, the scene fades in over it.
  const awaiting3D = view != null && view.mode === '3d' && !view.shown && !view.from;
  return (
    <div className={`map-view${view?.shown ? ' three-d' : ''}${awaiting3D ? ' awaiting-3d' : ''}`}>
      <MapContainer
        ref={setMap}
        bounds={extent}
        maxZoom={MAX_ZOOM}
        scrollWheelZoom
        // Shift-drag would draw Leaflet's zoom box, which nothing in the site explains.
        boxZoom={false}
        zoomControl={false}
        maxBoundsViscosity={1.0}
      >
        <SiteOpeningView extent={extent} />
        <HandOff extent={extent} />
        <Prepare3D />
        <ReturnView />
        <ReopenScene />
        <RegisterMap />
        <BaseLayers baseId={baseId} variableShown={Boolean(selectedData)} />
        {/* The interpolated field: over the basemap, under the outline and the points. */}
        <Pane name="fieldPane" style={{ zIndex: 350 }} />
        {/* Leaflet reads the width once: the control is made again as the layout changes. */}
        <ScaleControl key={phone ? 'phone' : 'wide'} imperial={false} maxWidth={phone ? PHONE_SCALE_MAX_WIDTH : SCALE_MAX_WIDTH} />
        <CatchmentLayers
          areas={areas}
          activeAreaId={activeAreaId}
          dataOption={selectedData}
          onAreaClick={selectArea}
          recenterSignal={shouldRecenter}
          onRecenterHandled={recenterHandled}
          centroid={centroid}
          defaultColour={defaultColour}
          depth={depth}
          season={season}
          redoxMin={redoxMin}
          redoxMax={redoxMax}
          areaWash={washesSite(baseId)}
        />
      </MapContainer>
      {view && view.mode !== '2d' && (
        <SceneBoundary onFail={view.failed3D}>
          <Suspense fallback={null}>
            <Site3D areaColour={areaColour(activeAreaId != null, defaultColour)} />
          </Suspense>
        </SceneBoundary>
      )}
      {view && <No3DNote shown={view.no3D} onDone={view.dismissNo3D} />}
      <BaseSwitcher baseId={baseId} onBase={setBaseId} />
      <ViewControls map={map} onReset={() => setShouldRecenter(true)} />
    </div>
  );
}

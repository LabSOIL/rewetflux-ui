import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { MapContainer, Pane, ScaleControl, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { CatchmentLayers } from './Catchment';
import { BaseLayers, BaseSwitcher, DEFAULT_BASEMAP_ID } from './Layers';
import TowerMarker from './TowerMarker';
import ViewControls from './ViewControls';
import { BASEMAP_LAYERS, MAX_ZOOM } from './basemap';
import { applySiteOpeningView, panelReach } from './siteOpeningView';
import { REOPEN_MARGIN, mercator, withinGround } from '../site3d/geo';
import { mapViewOf, useView, zoomFor } from '../../contexts/ViewContext';
import { SCALE_MAX_WIDTH, areaColour } from './mapStyle';
import './MapView.css';

const Site3D = lazy(() => import('../site3d/Site3D'));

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

function SiteOpeningView({ extent }) {
  const map = useMap();
  useEffect(() => {
    applySiteOpeningView(map, extent, panelReach(map));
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
        <Prepare3D />
        <ReturnView />
        <ReopenScene />
        <RegisterMap />
        <BaseLayers baseId={baseId} />
        {/* The interpolated field: over the basemap, under the outline and the points. */}
        <Pane name="fieldPane" style={{ zIndex: 350 }} />
        <ScaleControl imperial={false} maxWidth={SCALE_MAX_WIDTH} />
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
          areaWash={!BASEMAP_LAYERS.find(layer => layer.id === baseId)?.site}
        />
        <TowerMarker />
      </MapContainer>
      {view && view.mode !== '2d' && (
        <Suspense fallback={null}>
          <Site3D areaColour={areaColour(activeAreaId != null, defaultColour)} />
        </Suspense>
      )}
      <BaseSwitcher baseId={baseId} onBase={setBaseId} />
      <ViewControls map={map} onReset={() => setShouldRecenter(true)} />
    </div>
  );
}

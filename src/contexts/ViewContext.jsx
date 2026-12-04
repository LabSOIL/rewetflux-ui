import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { DEFAULT_BASEMAP_ID } from '../components/maps/basemap';
import { signal } from '../components/site3d/signal';

const ViewContext = createContext(null);

/** The 3D slices' spacing as the site opens: metres of drop per 10 cm of depth at full tilt. */
export const DEFAULT_LAYER_SPACING = 30;

/** The map zoom whose ground scale the 3D view shows flat when tilting as you zoom; closer in, it tilts. */
export const FLAT_ZOOM = 17;

/** Whether the browser draws WebGL2, which the 3D scene needs. */
export function drawsWebGL2() {
  if (typeof window === 'undefined' || typeof window.WebGLRenderingContext === 'undefined') return false;
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

/** Whether the site opens in 3D: where the browser draws WebGL2, unless the link asks for the map with `?view=2d`. */
export function opensIn3D() {
  if (typeof window === 'undefined' || typeof window.WebGLRenderingContext === 'undefined') return false;
  if (new URLSearchParams(window.location.search).get('view') === '2d') return false;
  return drawsWebGL2();
}
const EQUATOR_METRES_PER_PIXEL = 156543.03392;

/** The ground metres one pixel spans at a web map zoom and latitude. */
export const metresPerPixel = (zoom, lat) => (EQUATOR_METRES_PER_PIXEL * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;

/** The web map zoom at which one pixel spans `metres` of ground at a latitude. */
export const zoomFor = (metres, lat) => Math.log2((EQUATOR_METRES_PER_PIXEL * Math.cos((lat * Math.PI) / 180)) / metres);

/** The 2D map's view as the 3D scene opens from it: its centre and its north and south edges. */
export const mapViewOf = map => {
  const bounds = map.getBounds();
  const centre = map.getCenter();
  return { centre: [centre.lat, centre.lng], north: bounds.getNorth(), south: bounds.getSouth() };
};

/**
 * Holds whether the site shows as the 2D map or the 3D scene, and the basemap both draw.
 * `mode` is '2d', '3d' while the scene is open, or 'leaving' while it goes back to the map;
 * `shown` is true once the scene covers the map, so the map stays visible while it loads; `from` is
 * the map's view when 3D opened from the map, and null when the site opened in 3D;
 * `returnTo` is where the scene looked as it handed back, `{ lon, lat, metresPerPixel }`;
 * `layers` is whether the 3D layers are on, which tilts the scene and shows the slices; off, the
 * open scene looks straight down, and with them on it cuts through the ground and the slices;
 * `layerSpacing` is how far apart its slices hang, in metres per 10 cm of depth.
 * While the scene is open it registers its camera, `{ zoomIn, zoomOut, reset }`, in `camera`,
 * and sets its heading and tilt in radians, `[azimuth, polar]`, on the `compass` signal.
 * `can3D()` says whether the browser draws the scene; where it does not, the map stays and `no3D`
 * is true until `dismissNo3D()`.
 */
export function ViewProvider({ children, start3D = opensIn3D, draws3D = drawsWebGL2 }) {
  const [initially3D] = useState(start3D);
  // Whether the scene can open, asked once when it is first opened; opening in 3D settles it.
  const drawsRef = useRef(initially3D ? true : null);
  // Set when something asked for the scene where it cannot open, so the map can say why it stays.
  const [no3D, setNo3D] = useState(false);
  const can3D = useCallback(() => {
    drawsRef.current ??= draws3D();
    if (!drawsRef.current) setNo3D(true);
    return drawsRef.current;
  }, [draws3D]);
  const dismissNo3D = useCallback(() => setNo3D(false), []);
  const [mode, setMode] = useState(initially3D ? '3d' : '2d');
  const [from, setFrom] = useState(null);
  const [shown, setShown] = useState(false);
  const [baseId, setBaseId] = useState(DEFAULT_BASEMAP_ID);
  const [returnTo, setReturnTo] = useState(null);
  // The 3D layers start off, so the scene first looks like the map; the rail button turns them on.
  const [layers, setLayers] = useState(false);
  const [layerSpacing, setLayerSpacing] = useState(DEFAULT_LAYER_SPACING);

  // Where the browser cannot draw the scene, the map stays: nothing opens it.
  const open3D = useCallback(view => {
    if (!can3D()) return;
    setFrom(view);
    setMode('3d');
  }, [can3D]);
  // Whether the scene left, or is leaving, past its ground: it hands over without flattening first, and
  // the map reopens it when it zooms back in over the site.
  const leftPast = useRef(false);
  // The surroundings' Web Mercator bounds, once the scene's code has loaded; the map reads them to reopen it.
  const ground = useRef(null);
  const leave3D = useCallback(options => {
    // The rail button passes its click event; only `quick: true` asks for the quick hand-over.
    leftPast.current = options?.quick === true;
    setMode(current => (current === '3d' ? 'leaving' : current));
  }, []);
  // The map registers how to read its view, so the 3D layers can open from where it is.
  const mapView = useRef(null);
  const registerMap = useCallback(readView => {
    mapView.current = readView;
  }, []);
  const camera = useRef(null);
  const registerCamera = useCallback(actions => {
    camera.current = actions;
  }, []);
  const readMap = useCallback(() => mapView.current?.() ?? null, []);
  const compass = useMemo(() => signal(null), []);
  // The 3D layers button: it turns the layers on or off, and opens the scene when they come on
  // over the 2D map. An open scene stays open when they go off, looking straight down.
  const toggleLayers = useCallback(() => {
    if (layers) {
      setLayers(false);
      return;
    }
    if (mode === '2d') {
      if (!can3D()) return;
      open3D(mapView.current?.() ?? null);
    }
    setLayers(true);
  }, [layers, mode, open3D, can3D]);
  const toggle3D = useCallback(() => {
    if (mode === '2d') open3D(readMap());
    else leave3D();
  }, [mode, open3D, leave3D, readMap]);
  const closed = useCallback(() => {
    setShown(false);
    setMode('2d');
    setLayers(false);
  }, []);
  // The scene failed as it opened: the map takes back over, says why, and the scene is not offered again.
  const failed3D = useCallback(() => {
    drawsRef.current = false;
    setNo3D(true);
    closed();
  }, [closed]);

  const value = useMemo(
    () => ({
      mode,
      from,
      shown,
      baseId,
      returnTo,
      layers,
      layerSpacing,
      setBaseId,
      setShown,
      setReturnTo,
      setLayers,
      setLayerSpacing,
      open3D,
      leave3D,
      toggle3D,
      leftPast,
      ground,
      toggleLayers,
      registerMap,
      readMap,
      camera,
      registerCamera,
      compass,
      closed,
      can3D,
      no3D,
      dismissNo3D,
      failed3D,
    }),
    [
      mode,
      from,
      shown,
      baseId,
      returnTo,
      layers,
      layerSpacing,
      open3D,
      leave3D,
      toggle3D,
      toggleLayers,
      registerMap,
      readMap,
      registerCamera,
      compass,
      closed,
      can3D,
      no3D,
      dismissNo3D,
      failed3D,
    ],
  );
  return <ViewContext.Provider value={value}>{children}</ViewContext.Provider>;
}

/** The view state, or null outside a ViewProvider, where the map offers no 3D. */
export const useView = () => useContext(ViewContext);

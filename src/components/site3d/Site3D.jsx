import { useEffect, useMemo, useRef, useState } from 'react';
import { SLICE_VARIABLE, getArea, getSeasonalAt, getSeasonalProfiles, getSeasonsWithData, isInterpolated } from '../../data';
import { getSurroundings, getTerrain } from '../../data/terrain';
import { useSelection } from '../../contexts/SelectionContext';
import { DEFAULT_LAYER_SPACING, FLAT_ZOOM, metresPerPixel, useView, zoomFor } from '../../contexts/ViewContext';
import { scaleBar } from '../maps/mapStyle';
import { theme } from '../../theme';
import { LAYER_FOR_VARIABLE, PROFILE_TYPE_FOR_DATA, VARIABLE_FOR_LAYER, valueText, variableLegend } from '../../utils/colourMap';
import { redoxRange } from '../../utils/redoxRange';
import { openingSeason } from '../../utils/seasons';
import { BASEMAP_LAYERS } from '../maps/basemap';
import Legend from '../maps/Legend';
import {
  DEPTHS,
  colourLookup,
  crossSection,
  depthField,
  hexChannels,
  paintField,
  readingRange,
  ringCoverage,
} from './fields';
import { positionDots } from './dots';
import { cutLine, ringCentre } from './geo';
import ProfilePanel from './ProfilePanel';
import { signal, useSignal } from './signal';
import { OPENING_CUT_ANGLE, SiteScene, ZOOM_STEP } from './scene';
import { terrainModel } from './terrain';
import { siteField, siteGrid } from '../../utils/gaussianMap';
import { fieldPoints } from '../maps/fieldImage';
import { loadTower } from './tower';
import { basemapCanvas } from './tiles';
import './Site3D.css';

const TEXTURE_CELLS = 320;
const SURROUNDINGS_CELLS = 512;
const BASEMAP_ZOOM = 19;
// The surroundings' basemap zoom: about 1.6 m a pixel, 1600 px across, which uploads without a stall.
const SURROUNDINGS_ZOOM = 16;
const CUT_SAMPLES = 240;
const LANDSCAPE_SAMPLES = 400;
const SHOW_MS = 120;
const FADE_MS = 200;
const FLATTEN_MS = 500;
const FOV = 30;

// The site in local metres: its ground, polygon, raster grid and the positions, from the built-in data.
function siteModel() {
  const terrain = terrainModel(getTerrain());
  const area = getArea();
  const { toLocal, halfWidth, halfHeight } = terrain.frame;
  const ring = area.geom.coordinates[0].map(([lon, lat]) => toLocal(lon, lat));
  const grid = {
    width: TEXTURE_CELLS,
    height: Math.round((TEXTURE_CELLS * halfHeight) / halfWidth),
    halfWidth,
    halfHeight,
  };
  // The area lists a position once under each type of data it holds, with the same id: one dot
  // each, but every entry kept for the readings, as the map reads them.
  const { sensors } = area;
  const positions = [...new Map(sensors.map(s => [s.id, s])).values()].map(s => {
    const [x, y] = toLocal(s.geom['4326'].x, s.geom['4326'].y);
    return { id: s.id, name: s.name, x, y };
  });
  const centre = ringCentre(ring);

  // The surroundings, with a hole one coarse cell inside the block, whose own ground fills it.
  const around = terrainModel(getSurroundings());
  const aroundGrid = {
    width: SURROUNDINGS_CELLS,
    height: SURROUNDINGS_CELLS,
    halfWidth: around.frame.halfWidth,
    halfHeight: around.frame.halfHeight,
  };
  const inset = (2 * around.frame.halfWidth) / (around.nx - 1);
  const aroundOffset = terrain.frame.toLocal(...around.frame.toLonLat(0, 0));
  const hole = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) =>
    around.frame.toLocal(...terrain.frame.toLonLat(sx * (halfWidth - inset), sy * (halfHeight - inset))),
  );
  return {
    terrain,
    ring,
    grid,
    coverage: ringCoverage(ring, grid),
    // The project's interpolation grid over the outline, which the slices' fields are solved on.
    mapGrid: siteGrid(area.geom.coordinates[0]),
    positions,
    sensors,
    centre,
    reach: Math.max(...ring.map(([e, n]) => Math.hypot(e - centre[0], n - centre[1]))),
    openingSeason: openingSeason(getSeasonsWithData(SLICE_VARIABLE)),
    surroundings: {
      terrain: around,
      grid: aroundGrid,
      coverage: ringCoverage(hole, aroundGrid),
    },
    landscape: {
      offset: aroundOffset,
      halfWidth: around.frame.halfWidth,
      halfHeight: around.frame.halfHeight,
    },
    // The ground in the block's frame and base: the block's own inside it, the surroundings' outside,
    // a metre low as the scene draws them.
    landscapeHeight: (e, n) =>
      Math.abs(e) <= halfWidth && Math.abs(n) <= halfHeight
        ? terrain.heightAt(e, n)
        : around.heightAt(e - aroundOffset[0], n - aroundOffset[1]) + around.base - terrain.base - 1,
  };
}

let modelCache = null;
const cachedModel = () => {
  modelCache ??= siteModel();
  return modelCache;
};

// Basemap canvases by layers, bounds and zoom: drawn once, whether ahead of time or on opening.
const canvases = new Map();
const cachedCanvas = (layers, bounds, zoom) => {
  const key = `${layers.map(l => l.id).join('+')}|${zoom}|${bounds.join(',')}`;
  if (!canvases.has(key)) canvases.set(key, basemapCanvas(layers, bounds, zoom, theme.mapUnderlay));
  return canvases.get(key);
};
const layersOf = baseId => BASEMAP_LAYERS.filter(l => l.id === baseId);

/** The surroundings' Web Mercator bounds, [west, south, east, north], which the map reads to hand over to the scene. */
export const groundBounds = () => cachedModel().surroundings.terrain.frame.mercatorBounds;

/**
 * The steps that ready the scene ahead of opening it, in order: the site model, each basemap
 * canvas, the opening season's rasters and the tower. Each is cached, so a step run twice, or
 * after the scene opened, costs nothing, and each is small enough to run in its own idle slot.
 */
export function prepareSteps(baseId) {
  const layers = layersOf(baseId);
  return [
    () => cachedModel(),
    () => cachedCanvas(layers, cachedModel().terrain.frame.mercatorBounds, BASEMAP_ZOOM),
    () => cachedCanvas(layers, cachedModel().surroundings.terrain.frame.mercatorBounds, SURROUNDINGS_ZOOM),
    () => {
      const model = cachedModel();
      cachedRasters(model, model.openingSeason);
    },
    () => {
      loadTower();
    },
  ];
}

/** Builds the site model, draws the basemaps the scene opens with and loads the tower, ahead of opening it. */
export function prepare(baseId) {
  for (const step of prepareSteps(baseId)) step();
}

// The rasters by season: painted once, ahead of opening for the season the map opens on.
const rasterCache = new Map();
const cachedRasters = (model, season) => {
  if (!rasterCache.has(season)) rasterCache.set(season, seasonRasters(model, season));
  return rasterCache.get(season);
};

// The layer the slices draw, as the legends and readings name it.
const SLICE_LAYER = LAYER_FOR_VARIABLE[SLICE_VARIABLE];

// The interpolated rasters of one season: a field per depth through the probe readings, painted over
// the grid on one scale over every depth, so the slices compare.
function seasonRasters(model, season) {
  const { toLocal, toLonLat } = model.terrain.frame;
  const probes = getSeasonalProfiles(SLICE_VARIABLE, season).map(p => {
    const { x: lon, y: lat } = p.geom['4326'];
    const [x, y] = toLocal(lon, lat);
    return { name: p.name, x, y, lon, lat, values: DEPTHS.map(d => p.values[d]) };
  });
  const range = readingRange(probes) ?? { min: -1, max: 1 };
  const { colorScale: scale } = variableLegend(SLICE_LAYER, { values: [range.min, range.max] });
  const colour = colourLookup(value => hexChannels(scale(value).hex()), range.min, range.max);
  const fields = DEPTHS.map((_, k) => depthField(probes, k, model.mapGrid, toLonLat));
  return {
    probes,
    fields,
    colour,
    range,
    scale,
    rasters: fields.map(field => paintField(field, model.coverage, model.grid, colour)),
  };
}

// The 2D map's view in local metres: its centre and the ground it spans north to south.
function mapView(model, from) {
  const { toLocal } = model.terrain.frame;
  if (!from?.centre) return { centre: model.centre, height: 2 * model.terrain.frame.halfHeight };
  const [lat, lng] = from.centre;
  return {
    centre: toLocal(lng, lat),
    height: toLocal(lng, from.north)[1] - toLocal(lng, from.south)[1],
  };
}

// A slice's or probe's value with its unit, as the map's hover names it.
const sliceValue = value => valueText(SLICE_LAYER, value);

function tooltipText(hover, reading, fieldLabel) {
  if (hover.kind === 'slice') {
    return Number.isFinite(hover.value)
      ? `${hover.depth} cm: ${sliceValue(hover.value)} (interpolated)`
      : `${hover.depth} cm: no data`;
  }
  if (hover.kind === 'probe') {
    return Number.isFinite(hover.value)
      ? `${hover.name}, ${hover.depth} cm: ${sliceValue(hover.value)}`
      : `${hover.name}, ${hover.depth} cm: no reading`;
  }
  if (hover.kind === 'field') return fieldLabel?.(hover.value) ?? null;
  if (hover.kind === 'ground') return `Ground ${hover.elevation.toFixed(1)} m`;
  if (hover.kind === 'position' && reading?.(hover.name)) return `${hover.name}: ${reading(hover.name)}`;
  return hover.name;
}

function HoverTip({ hover, reading, fieldLabel }) {
  const at = useSignal(hover);
  if (!at) return null;
  // A point or the tower takes the 2D map's own hover label, above it, so the two views match.
  if (at.anchor) {
    const value = at.kind === 'position' ? reading?.(at.name) : null;
    return (
      <div
        className="leaflet-tooltip leaflet-tooltip-top site3d-map-tooltip"
        style={{ left: at.anchor[0], top: at.anchor[1] }}
      >
        {value ? (
          <>
            <strong>{at.name}</strong>
            <br />
            {value}
          </>
        ) : (
          at.name
        )}
      </div>
    );
  }
  const text = tooltipText(at, reading, fieldLabel);
  if (!text) return null;
  return (
    <div className="site3d-tooltip" style={{ left: at.clientX, top: at.clientY }}>
      {text}
    </div>
  );
}

// The map's scale bar, drawn by the scene while it stands in for the map, where the map has it.
function ScaleBar({ groundScale }) {
  const resolution = useSignal(groundScale);
  if (!resolution) return null;
  const { width, label } = scaleBar(resolution);
  return (
    <div className="leaflet-bottom leaflet-left site3d-scale">
      <div className="leaflet-control-scale leaflet-control">
        <div className="leaflet-control-scale-line" style={{ width }}>
          {label}
        </div>
      </div>
    </div>
  );
}

function CutProfile({ profile, colour, base }) {
  const samples = useSignal(profile);
  return samples ? <ProfilePanel samples={samples} colour={colour} base={base} /> : null;
}

/**
 * The site in 3D over the map: it opens from above, framed as the map was, and tilts to show
 * the slices of the interpolated variable at its depths hanging under the ground, with an optional cross-section.
 */
export default function Site3D({ areaColour }) {
  const view = useView();
  const { variable, option, season, selectOption } = useSelection();
  const model = useMemo(cachedModel, []);
  const holder = useRef(null);
  const scene = useRef(null);
  // The basemap the detail tiles are drawn from, read when they are asked for.
  const baseId = useRef(view.baseId);
  baseId.current = view.baseId;
  // Opened from the map, the scene starts where the map was; opened by a link, where the map opened.
  const start = useRef(mapView(model, view.from ?? view.readMap()));
  const [phase, setPhase] = useState('loading');
  // The cross-section's handles set its direction in degrees and its offset from the polygon's
  // centre as a share of its reach; the rail turns it on and off.
  const [cut, setCut] = useState({ angle: OPENING_CUT_ANGLE, offset: 0 });
  const cutOn = view.layers && view.crossSection && phase !== 'returning' && phase !== 'fading';
  // Hovering and the cut's profile change often: they are signals, so only their own parts re-render.
  const hover = useMemo(() => signal(null), []);
  const profile = useMemo(() => signal(null), []);
  const groundScale = useMemo(() => signal(null), []);

  const rasters = useMemo(() => cachedRasters(model, season), [model, season]);

  // Every variable colours the position dots by its value at the depth and season, on the legend
  // the 2D map draws it on, from the sensors its markers are drawn at. With the 3D layers on, the
  // sliced variable's legend is the slices'.
  const sliced = variable === SLICE_VARIABLE;
  const layer = LAYER_FOR_VARIABLE[variable];
  const { legend, colours, shown, reading } = useMemo(() => {
    // A variable the map draws no markers for shows no dots either.
    if (!layer) return { legend: null, colours: {}, shown: new Set(), reading: null };
    const sensors = model.sensors.filter(s => s.profile_type === PROFILE_TYPE_FOR_DATA[layer]);
    // The shown season's values alone, as the 2D map spans them.
    const values = sensors.map(s => getSeasonalAt(s.id, VARIABLE_FOR_LAYER[layer], option, season));
    const range = redoxRange(model.sensors, option, season);
    const scale = sliced && view.layers
      ? { ...variableLegend(layer), colorScale: rasters.scale, minVal: rasters.range.min, maxVal: rasters.range.max }
      : layer === 'Redox'
      ? variableLegend('Redox', { redoxMin: range.min, redoxMax: range.max })
      : variableLegend(layer, { values });
    return { legend: scale, shown: new Set(sensors.map(s => s.id)), ...positionDots({ layer, legend: scale, sensors, depth: option, season }) };
  }, [sliced, layer, model, option, season, rasters, view.layers]);

  // While the scene stands in for the map (the slices off), the ground inside the polygon shows an
  // interpolated variable's field as the 2D map draws it under its points, and reads it on hover.
  const mapLook = !(sliced && view.layers);
  const groundField = useMemo(() => {
    if (!layer || !legend || !mapLook || !isInterpolated(variable)) return null;
    const points = fieldPoints({ sensors: model.sensors }, layer, option, season);
    if (!points.some(p => Number.isFinite(p.value))) return null;
    const field = siteField(model.mapGrid, points);
    const { toLonLat } = model.terrain.frame;
    const valueAt = (x, y) => field(...toLonLat(x, y));
    const colour = colourLookup(value => hexChannels(legend.colorScale(value).hex()), legend.minVal, legend.maxVal);
    return { pixels: paintField(valueAt, model.coverage, model.grid, colour), valueAt };
  }, [variable, layer, legend, mapLook, model, option, season]);
  const fieldLabel = useMemo(
    () => (layer ? value => (Number.isFinite(value) ? `${option} cm: ${valueText(layer, value, option)} (interpolated)` : null) : null),
    [layer, option],
  );

  // The cut line at a direction in degrees, with the samples along the block for the layers' face
  // and the profile, and along the whole surroundings for the landscape's face.
  const cutAt = useMemo(() => {
    const { halfWidth, halfHeight } = model.terrain.frame;
    const { offset: [oe, on], halfWidth: aw, halfHeight: ah } = model.landscape;
    return angle => {
      const line = cutLine(model.centre, angle, cut.offset * model.reach, halfWidth, halfHeight);
      if (!line) return { line };
      const long = cutLine([model.centre[0] - oe, model.centre[1] - on], angle, cut.offset * model.reach, aw, ah);
      return {
        line,
        samples: crossSection({
          from: line.from,
          to: line.to,
          count: CUT_SAMPLES,
          heightAt: model.terrain.heightAt,
          fields: rasters.fields,
          ring: model.ring,
        }),
        landscape:
          long &&
          crossSection({
            from: [long.from[0] + oe, long.from[1] + on],
            to: [long.to[0] + oe, long.to[1] + on],
            count: LANDSCAPE_SAMPLES,
            heightAt: model.landscapeHeight,
            fields: [],
            ring: model.ring,
          }),
      };
    };
  }, [cut.offset, model, rasters]);

  // The view controls steer the scene's camera while it is open, and its compass shows its heading.
  const { registerCamera, compass } = view;
  // Past the ground the scene hands over at once, flat or not; the latest handler is read when it fires.
  const leavePast = useRef(() => {});
  leavePast.current = () => view.leave3D({ quick: true });
  // Whether the 3D layers are on, as the scene last heard it; the scene starts in this state.
  const layersOn = useRef(view.layers);
  useEffect(() => {
    const onCompass = (azimuth, polar) => compass.set([azimuth, polar]);
    // The distance at which the scene shows the ground at the map's scale at the flat zoom.
    const lat = model.terrain.frame.toLonLat(...model.centre)[1];
    const flat =
      (metresPerPixel(FLAT_ZOOM, lat) * holder.current.clientHeight) / 2 / Math.tan((FOV / 2) * (Math.PI / 180));
    const site = new SiteScene(holder.current, {
      ...model,
      spacing: DEFAULT_LAYER_SPACING,
      flat,
      layers: layersOn.current,
      zoomOf: resolution => zoomFor(resolution, lat),
      detail: {
        baseZoom: SURROUNDINGS_ZOOM,
        maxZoom: () => Math.max(...layersOf(baseId.current).map(l => l.maxNativeZoom)),
        draw: (bounds, zoom) => basemapCanvas(layersOf(baseId.current), bounds, zoom, theme.mapUnderlay),
      },
      onGroundScale: groundScale.set,
      onPastGround: () => leavePast.current(),
      onHover: hover.set,
      onPick: selectOption,
      onCompass,
      onCutSamples: profile.set,
      onCut: setCut,
    });
    site.show(site.topDownView(start.current.centre, start.current.height));
    scene.current = site;
    registerCamera({
      zoomIn: () => site.nudge({ zoom: 1 / ZOOM_STEP }),
      zoomOut: () => site.nudge({ zoom: ZOOM_STEP }),
      reset: () => site.resetView(),
    });
    let disposed = false;
    loadTower().then(geometry => {
      if (geometry && !disposed) site.setTower(geometry);
    });
    return () => {
      disposed = true;
      registerCamera(null);
      compass.set(null);
      site.dispose();
    };
  }, [model, selectOption, hover, profile, registerCamera, compass, groundScale]);

  // The block's and the surroundings' basemaps; once drawn, the shaders compile and the textures
  // upload before the scene shows, so its first frames do not stall.
  useEffect(() => {
    let cancelled = false;
    const layers = layersOf(view.baseId);
    const draw = (bounds, zoom) => cachedCanvas(layers, bounds, zoom);
    const aroundBounds = model.surroundings.terrain.frame.mercatorBounds;
    Promise.all([draw(model.terrain.frame.mercatorBounds, BASEMAP_ZOOM), draw(aroundBounds, SURROUNDINGS_ZOOM)]).then(
      ([block, around]) => {
        if (cancelled) return;
        scene.current.setAreaWash(!layers.some(layer => layer.site));
        scene.current.setBasemap(block);
        scene.current.setSurroundingsBasemap(around);
        scene.current.setDetail(null);
        scene.current.scheduleDetail();
        scene.current.warm();
        setPhase(current => (current === 'loading' ? 'showing' : current));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [view.baseId, model]);

  useEffect(() => {
    scene.current.setRasters({ ...rasters, grid: model.grid });
  }, [rasters, model]);

  // The slices, their labels and the probes show only with the 3D layers on, and only for the sliced variable.
  useEffect(() => {
    scene.current.setSelectedDepth(sliced && view.layers ? option : null);
    scene.current.setLayersShown(sliced && view.layers);
  }, [sliced, option, view.layers]);

  useEffect(() => {
    scene.current.setPositionColours(colours, shown);
  }, [colours, shown]);

  useEffect(() => {
    scene.current.setGroundField(groundField?.pixels ?? null, model.grid, groundField?.valueAt ?? null);
  }, [groundField, model]);


  useEffect(() => {
    if (areaColour) scene.current.setAreaColour(areaColour);
  }, [areaColour]);

  useEffect(() => {
    scene.current.setCut(cutOn ? { cutAt, angle: cut.angle, offset: cut.offset } : null);
  }, [cutOn, cutAt, cut]);

  useEffect(() => {
    if (layersOn.current === view.layers) return;
    layersOn.current = view.layers;
    if (phase === 'open') scene.current.setLayers(view.layers);
  }, [view.layers, phase]);

  useEffect(() => {
    scene.current.chooseSpacing(view.layerSpacing);
  }, [view.layerSpacing]);

  useEffect(() => {
    if (phase === 'showing') {
      const timer = setTimeout(() => {
        const site = scene.current;
        view.setShown(true);
        setPhase('flying');
        const opened = () => {
          site.setSteering(true);
          setPhase('open');
        };
        // Opened by the 3D layers button, it flies from above to the oblique view; otherwise it stays
        // straight down where the map was, looking like the map until the layers are turned on.
        if (view.from && view.layers) site.flyTo(site.obliqueView(), opened);
        else opened();
      }, SHOW_MS);
      return () => clearTimeout(timer);
    }
    if (phase === 'fading') {
      const timer = setTimeout(view.closed, FADE_MS);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [phase, view]);

  useEffect(() => {
    if (view.mode !== 'leaving' || phase === 'returning' || phase === 'fading') return;
    setPhase('returning');
    hover.set(null);
    const site = scene.current;
    site.setSteering(false);
    // The map takes over where the scene looks, once it is flat and north up.
    const back = () => {
      if (phase !== 'loading') view.setReturnTo(site.groundView());
      view.setShown(false);
      setPhase('fading');
    };
    // Past the ground, or flat already: no flight, the map takes the view as it is, flat and north up.
    if (phase === 'loading' || view.leftPast.current || site.isFlat()) back();
    else site.flyTo(site.flatView(), back, FLATTEN_MS);
  }, [view, phase, hover]);

  const visible = phase !== 'loading' && phase !== 'fading';
  return (
    <>
      {phase === 'loading' && <div className="site3d-loading">Loading the 3D view</div>}
      <div className={`site3d${visible ? ' visible' : ''}`} data-phase={phase}>
        <div className={`site3d-canvas${view.layers ? '' : ' map-look'}`} ref={holder} />
        <div className="map-card site3d-card">
          {legend && <Legend {...legend} />}
        </div>
        {cutOn && sliced && <CutProfile profile={profile} colour={rasters.colour} base={model.terrain.base} />}
        <HoverTip hover={hover} reading={reading} fieldLabel={fieldLabel} />
        {!view.layers && <ScaleBar groundScale={groundScale} />}
        <div className="site3d-attribution">
          Terrain and basemap &copy;{' '}
          <a href="https://www.swisstopo.admin.ch/" target="_blank" rel="noopener noreferrer">
            swisstopo
          </a>
        </div>
      </div>
    </>
  );
}

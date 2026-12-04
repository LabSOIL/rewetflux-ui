import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { frameDecision } from './frames';
import { bearing, densifyRing, innerPoint, insideRing, labelCorner, mercator, offsetThrough, ringCentre, ringSpan, viewCutAngle, viewFootprint, withinGround, LEAVE_MARGIN } from './geo';
import { detailView, needsDetail } from './detail';
import { TOWER_HEIGHT, symbolScale } from './tower';
import { theme } from '../../theme';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { AREA_FILL_OPACITY, AREA_STROKE_PIXELS, MARKER_FILL_PIXELS, MARKER_OUTER_PIXELS, areaColour, towerScale } from '../maps/mapStyle';
import { getTowerIcon } from '../../data/tower';
import { getTower } from '../../data';
import { isTap, startGesture, stepGesture } from './touch';
import { isPhone } from '../../utils/phone';

// Scene axes: x east, y metres above the terrain base, z south.
const FOV = 30;
const GROUND_SLAB = 3;
const SLICE_SLAB = 1.2;
const EDGE_STEP = 1.5;
// The tower is drawn true to size close in, and never less than this many pixels tall further out.
const TOWER_MIN_PIXELS = 56;
// How far below the lowest ground along a cut the landscape's cut face reaches, in metres.
const LANDSCAPE_FLOOR = 40;
// The cut shows only on a tilted view: it turns on above the first tilt and off below the second, in radians.
const CUT_ON_TILT = (10 * Math.PI) / 180;
const CUT_OFF_TILT = (7 * Math.PI) / 180;
// The cut's handles sit this many metres above the ground on its stretch over the polygon: the
// move handles at these shares of it, the turn handles at its ends.
const MOVE_SHARES = [0.25, 0.75];
const HANDLE_LIFT = 1;
// A key moves the cut this share of the polygon's reach, or turns it this many degrees; Page Up
// and Page Down go four times as far. Shift while turning snaps the direction to the snap step.
const MOVE_KEY_STEP = 0.05;
const TURN_KEY_STEP = 5;
const TURN_SNAP = 15;
// The handles' icons: arrows across the cut for the move handles, turning arrows for the turn handles.
const MOVE_ICON = '<path d="M2 12 L7 7 V10 H17 V7 L22 12 L17 17 V14 H7 V17 Z" />';
const TURN_ICON =
  '<path d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z" />';
// Hovering picks at most this often, and never while the view is dragged.
const PICK_MS = 100;
// The position dots keep the 2D map's marker size on screen at every distance: the coloured dot
// its fill, inside a black border, a larger sphere seen from inside.
const DOT_PIXELS = MARKER_FILL_PIXELS;
const DOT_RADIUS = 1.1;
const EDGE_SCALE = MARKER_OUTER_PIXELS / MARKER_FILL_PIXELS;
// How near the pointer must come to a dot's edge, or to the tower's upright, to hover it, in pixels.
const HOVER_PIXELS = 6;
const TOWER_HOVER_PIXELS = 14;
// A tap reads a dot or the tower this near, in pixels, so a fingertip's target is at least 44 px across.
const TAP_PIXELS = 18;
const TOWER_TAP_PIXELS = 22;
// A two-finger drag the screen's height tilts the view this many radians.
const TOUCH_TILT = Math.PI;
// On the phone layout the view's middle keeps within the ground by this share of its half extent.
const PHONE_GROUND_INSET = 0.1;
// ...and zooms out this much past the distance at which it hands over, so the hand-over can be reached.
const PHONE_LEAVE_REACH = 1.05;
// On the phone layout the view is flat from this many times the oblique view's distance, so the
// oblique view, framed further out on a narrow screen, keeps its full tilt.
const PHONE_FLAT_SHARE = 2.2;
// The px a depth label keeps from the view's right edge, past its own offset from its point.
const LABEL_EDGE = 28;
const FLY_MS = 1000;
const RESET_MS = 800;
const OBLIQUE = { polar: 0.9, azimuth: -0.38 };
// The cut's direction as the scene opens: across the opening view's line of sight, in whole degrees.
export const OPENING_CUT_ANGLE = Math.round(viewCutAngle(OBLIQUE.azimuth));
// The tilt in radians at which the slices hang at their full spacing; they drop as the view tilts towards it.
export const TILTED = 0.9;
// A view tilted less than this counts as flat, so handing back to the map needs no flight.
const FLAT = 0.035;
// The polar angle of a view looking straight down, kept off zero so the camera has a heading.
const FLAT_POLAR = 0.0001;
// The slices sit this far above where they hang, so the top one lies on the ground without flickering into it.
const SURFACE_LIFT = 0.3;
// The camera's distance in metres, and the most tilt allowed: high close in, lower far out, so
// the edge of the surroundings stays below the horizon.
const MIN_DISTANCE = 30;
const MAX_DISTANCE = 3500;
const TILT_NEAR = { distance: 800, tilt: 1.25 };
const TILT_FAR = { distance: 3000, tilt: 0.75 };
// One step of the zoom buttons and of the keys, and the wheel's speed: about a quarter closer a notch.
export const ZOOM_STEP = 1.4;
const WHEEL_SPEED = 3;
// Tilting as you zoom: from flat at the flat distance the view tilts fully by this share of it,
// easing towards the tilt each frame.
const TILT_SPAN = 0.5;
const TILT_EASE = 0.35;
// The easing stops once the tilt is within this many radians of the one for the distance.
const TILT_REST = 0.0001;
const KEY_TURN = (5 * Math.PI) / 180;
// Unselected slices are drawn at this share of their colour.
const DIMMED = 0.5;
// The share of its colour the basemap around the layers keeps at full tilt, so it does not compete with them.
const BASEMAP_SHARE = 0.25;
// The surroundings' detail tiles are drawn once the view has rested this long, no more than this many pixels across.
const DETAIL_SETTLE_MS = 150;
const DETAIL_PIXELS = 3072;
// Peeled layers, those above the picked depth, fade to this opacity, a step a frame.
const PEELED = 0.1;
const PEEL_STEP = 0.12;

const SOIL = new THREE.Color(theme.soilCut);
const SOIL_DEEP = new THREE.Color(theme.soilCutDeep);
const MISSING = new THREE.Color(theme.disabled);

const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const lerp = (a, b, t) => a + (b - a) * t;
// The angle from a to b the short way round.
const turn = (a, b) => ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
const blendViews = (from, to, k) => ({
  target: from.target.clone().lerp(to.target, k),
  radius: lerp(from.radius, to.radius, k),
  polar: lerp(from.polar, to.polar, k),
  azimuth: from.azimuth + turn(from.azimuth, to.azimuth) * k,
});
const clamp01 = t => Math.min(1, Math.max(0, t));
const smooth = t => t * t * (3 - 2 * t);
const maxTilt = distance =>
  lerp(TILT_NEAR.tilt, TILT_FAR.tilt, clamp01((distance - TILT_NEAR.distance) / (TILT_FAR.distance - TILT_NEAR.distance)));
// A colour from 0 to 255 sRGB channels, or the no-data grey when there is no value.
const channels = rgb => (rgb ? new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace) : MISSING.clone());
// The vertical drop in metres below the ground of a depth's slice, at `spacing` metres per 10 cm:
// the shallowest, at `top`, lies on the ground, each deeper one a step further down.
const sliceDrop = (spacing, depth, top) => (spacing * (depth - top)) / 10;

function groundGeometry(terrain) {
  const { nx, ny, heights, eastOf, northOf } = terrain;
  const positions = new Float32Array(nx * ny * 3);
  const uvs = new Float32Array(nx * ny * 2);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      positions.set([eastOf(i), heights[k], -northOf(j)], k * 3);
      uvs.set([i / (nx - 1), 1 - j / (ny - 1)], k * 2);
    }
  }
  const index = [];
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      index.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// A wall hanging `thickness` metres under the ground along the edge points, coloured per point.
function wallGeometry(edge, heightAt, thickness, colourAt) {
  const positions = new Float32Array(edge.length * 6);
  const colours = new Float32Array(edge.length * 6);
  edge.forEach(([e, n], k) => {
    const h = heightAt(e, n);
    const top = colourAt(e, n);
    const bottom = top.clone().multiplyScalar(0.7);
    positions.set([e, h, -n, e, h - thickness, -n], k * 6);
    colours.set([top.r, top.g, top.b, bottom.r, bottom.g, bottom.b], k * 6);
  });
  const index = [];
  for (let k = 0; k < edge.length - 1; k++) {
    const a = 2 * k;
    index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function lineGeometry(points) {
  return new THREE.BufferGeometry().setFromPoints(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
}

// A texture from RGBA rows listed from the north, uploaded so row 0 sits at the top (v = 1).
function rowsTexture(pixels, width, height, colour) {
  const flipped = new Uint8Array(pixels.length);
  const row = width * 4;
  for (let j = 0; j < height; j++) flipped.set(pixels.subarray(j * row, (j + 1) * row), (height - 1 - j) * row);
  const texture = new THREE.DataTexture(flipped, width, height, THREE.RGBAFormat);
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function maskPixels(coverage, invert) {
  const pixels = new Uint8Array(coverage.length * 4);
  coverage.forEach((c, k) => pixels.fill(invert ? 255 - c : c, k * 4, k * 4 + 4));
  return pixels;
}

function makeLabel(text, onClick) {
  const element = document.createElement('div');
  element.className = 'site3d-label';
  element.textContent = text;
  if (onClick) {
    element.classList.add('site3d-label-button');
    element.addEventListener('pointerdown', event => {
      event.stopPropagation();
      onClick();
    });
  }
  const label = new CSS2DObject(element);
  label.center.set(0, 0.5);
  return label;
}

/**
 * The 3D site: the surroundings, then over them the ground of the block draped with the basemap,
 * the four depth slices hanging under the polygon, the probes, and a cut face along a
 * cross-section line. The surroundings are drawn first and the site over them, so the slices
 * show through the hills. Owns its renderer, camera and controls; the React view drives it
 * through the set* methods. It draws only while something changes: a change from outside asks
 * for a frame with `invalidate()`, and the frames run while a source keeps moving.
 */
export class SiteScene {
  constructor(container, { terrain, ring, grid, coverage, positions, surroundings, spacing, flat, layers = true, zoomOf, detail, insets = null, onGroundScale, onPastGround, onHover, onPick, onCompass, onCutSamples, onCut }) {
    this.container = container;
    // How far bars over the scene reach in from its top and bottom, `{ top, bottom }` in px, or
    // null: the opening view frames the site in the band between them.
    this.insets = insets;
    // What a tap read, kept on screen with the point it read until the next tap: `{ hit, world, offset }`.
    this.tapped = null;
    this.terrain = terrain;
    this.ring = ring;
    this.onHover = onHover;
    this.onPastGround = onPastGround;
    this.pastGround = false;
    this.onPick = onPick;
    this.onCompass = onCompass;
    // The map zoom for a ground resolution in metres per pixel, and a listener for that resolution.
    this.zoomOf = zoomOf;
    this.onGroundScale = onGroundScale;
    this.groundScale = null;
    // The finer basemap for the view on screen, drawn over the surroundings' base: `detail` gives
    // the tiles' `baseZoom` and the layer's `maxZoom()`, and `draw(mercatorBounds, zoom)` a canvas.
    this.detail = detail;
    this.detailShown = null;
    this.detailTexture = null;
    this.detailTimer = null;
    this.detailRequest = 0;
    this.onCutSamples = onCutSamples;
    this.onCut = onCut;
    this.cutActive = false;
    this.pickedAt = 0;
    this.chosenSpacing = spacing;
    this.spacing = 0;
    // Until the view says otherwise, the scene stands in for the map, its layers hidden.
    this.layersShown = false;
    this.shade = 1;
    this.dragging = false;
    this.steering = false;
    this.compass = null;
    this.flat = flat;
    this.manual = false;
    this.layers = layers;
    this.autoPolar = null;
    this.flight = null;
    this.cut = null;
    this.fields = [];
    this.pointer = null;
    this.requested = false;
    this.running = false;
    this.disposed = false;
    // The materials the cross-section cuts: the basemap's always, the slices' only when asked.
    this.clippable = { basemap: [], layers: [] };
    this.disposables = [];

    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.localClippingEnabled = true;
    this.renderer.autoClear = false;
    container.appendChild(this.renderer.domElement);
    this.labels = new CSS2DRenderer();
    this.labels.setSize(width, height);
    this.labels.domElement.className = 'site3d-labels';
    container.appendChild(this.labels.domElement);

    this.scene = new THREE.Scene();
    this.context = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, width / height, 1, 50000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    // Map gestures: left-drag moves over the ground, right-drag (or a modifier with left-drag)
    // turns and tilts, the wheel zooms towards the pointer; one finger moves, and two fingers are
    // the scene's own (`touchStep`): they pinch, twist and move, or tilt.
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.08,
      screenSpacePanning: false,
      zoomToCursor: true,
      zoomSpeed: WHEEL_SPEED,
      minDistance: MIN_DISTANCE,
      maxDistance: MAX_DISTANCE,
      maxPolarAngle: TILT_NEAR.tilt,
      mouseButtons: { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE },
      touches: { ONE: THREE.TOUCH.PAN, TWO: null },
      enabled: false,
    });
    this.controls.addEventListener('start', () => {
      this.dragging = true;
      this.invalidate();
    });
    this.controls.addEventListener('end', () => {
      this.dragging = false;
      this.invalidate();
    });
    this.controls.addEventListener('change', () => {
      this.invalidate();
      this.scheduleDetail();
    });

    for (const target of [this.scene, this.context]) {
      target.add(new THREE.HemisphereLight(theme.white, theme.groundLight, 2.1));
      const sun = new THREE.DirectionalLight(theme.white, 1.7);
      sun.position.set(-300, 420, 260);
      target.add(sun);
    }

    this.plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
    this.centre = ringCentre(ring);
    this.reach = Math.max(...ring.map(([e, n]) => Math.hypot(e - this.centre[0], n - this.centre[1])));
    this.edge = densifyRing(ring, EDGE_STEP);
    const tower = getTower();
    this.towerAt = tower ? this.terrain.frame.toLocal(...tower) : innerPoint(ring);

    this.buildGround(grid, coverage);
    this.buildSurroundings(surroundings);
    this.groundMercator = surroundings.terrain.frame.mercatorBounds;
    this.lat = this.terrain.frame.toLonLat(0, 0)[1];
    // The surroundings' ground in local metres, as [west, south, east, north].
    const [ae, an] = this.terrain.frame.toLocal(...surroundings.terrain.frame.toLonLat(0, 0));
    const { halfWidth: aw, halfHeight: ah } = surroundings.terrain.frame;
    this.groundBox = [ae - aw, an - ah, ae + aw, an + ah];
    // Far enough that the view crosses the surroundings' edge, and hands over, in a window of any shape.
    this.wideDistance = Math.max(MAX_DISTANCE, (1.05 * Math.max(aw, ah)) / Math.tan((FOV / 2) * (Math.PI / 180)));
    this.maxDistance = this.distanceLimit();
    this.controls.maxDistance = this.maxDistance;
    // The slices come with the variable's rasters, one per layer it holds.
    this.slices = [];
    this.buildPositions(positions);
    this.probes = new THREE.Group();
    this.scene.add(this.probes);
    this.buildCutHandles();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.bindPointer();
    this.invalidate();
  }

  /** Asks for a frame: the loop runs until a frame finds nothing moving. */
  invalidate() {
    this.requested = true;
    this.wake();
  }

  // Starts the loop when it is not running, with no draw asked for.
  wake() {
    if (this.running || this.disposed) return;
    this.running = true;
    this.renderer.setAnimationLoop(() => this.frame());
  }

  rest() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  track(material, group = 'layers') {
    this.disposables.push(material);
    this.clippable[group].push(material);
    return material;
  }

  buildGround(grid, coverage) {
    const { heightAt } = this.terrain;
    this.geometry = groundGeometry(this.terrain);
    this.insideMask = rowsTexture(maskPixels(coverage, false), grid.width, grid.height, false);
    this.outsideMask = rowsTexture(maskPixels(coverage, true), grid.width, grid.height, false);

    this.blockAround = new THREE.Mesh(
      this.geometry,
      this.track(new THREE.MeshLambertMaterial({ color: theme.sceneBlank, alphaMap: this.outsideMask, alphaTest: 0.5 }), 'basemap'),
    );
    this.surface = new THREE.Mesh(
      this.geometry,
      this.track(new THREE.MeshLambertMaterial({ color: theme.sceneBlank, alphaMap: this.insideMask, alphaTest: 0.5 }), 'basemap'),
    );
    this.surface.userData.kind = 'ground';
    const wall = new THREE.Mesh(
      wallGeometry(this.edge, heightAt, GROUND_SLAB, () => SOIL.clone()),
      this.track(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'basemap'),
    );
    // The outline is drawn in screen pixels, as wide as the 2D map's.
    const outlineGeometry = new LineGeometry();
    outlineGeometry.setPositions(this.edge.flatMap(([e, n]) => [e, heightAt(e, n) + 0.2, -n]));
    this.disposables.push(outlineGeometry);
    const outline = new Line2(
      outlineGeometry,
      this.track(new LineMaterial({
          color: theme.white,
          linewidth: AREA_STROKE_PIXELS,
          worldUnits: false,
          resolution: new THREE.Vector2(this.container.clientWidth || 1, this.container.clientHeight || 1),
        }), 'basemap'),
    );
    this.groundParts = [this.surface, wall, outline];
    this.groundMaterials = [this.surface.material, wall.material];
    this.outline = outline;
    // The polygon's fill as the 2D map draws it, a wash of its colour over the basemap, shown
    // while the layers are off and the scene stands in for the map.
    this.areaColour = areaColour(true);
    this.polygonFill = new THREE.Mesh(
      this.geometry,
      this.track(
        new THREE.MeshBasicMaterial({
          color: this.areaColour,
          alphaMap: this.insideMask,
          transparent: true,
          opacity: AREA_FILL_OPACITY,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
        'basemap',
      ),
    );
    this.polygonFill.visible = !this.layersShown;
    this.polygonFill.renderOrder = 1;
    this.context.add(this.blockAround);
    this.scene.add(...this.groundParts, this.polygonFill);
  }

  // The coarser ground around the block, placed in the block's frame and base, with a hole where
  // the block's own ground lies; it sits a metre low so the block's ground wins where they meet.
  buildSurroundings({ terrain, grid, coverage }) {
    this.holeMask = rowsTexture(maskPixels(coverage, true), grid.width, grid.height, false);
    this.around = new THREE.Mesh(
      groundGeometry(terrain),
      this.track(new THREE.MeshLambertMaterial({ color: theme.sceneBlank, alphaMap: this.holeMask, alphaTest: 0.5 }), 'basemap'),
    );
    const [e, n] = this.terrain.frame.toLocal(...terrain.frame.toLonLat(0, 0));
    this.around.position.set(e, terrain.base - this.terrain.base - 1, -n);
    this.context.add(this.around);
    this.drapeDetail(this.around.material);
  }

  // The detail over the base, where it lies: the material draws the detail's texture in place of its
  // basemap inside the detail's box, set as an origin and a size in the basemap's texture coordinates.
  drapeDetail(material) {
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    blank.needsUpdate = true;
    this.disposables.push(blank);
    this.detailUniforms = {
      detailMap: { value: blank },
      detailOrigin: { value: new THREE.Vector2() },
      detailSize: { value: new THREE.Vector2(1, 1) },
      detailOn: { value: 0 },
    };
    this.detailBlank = blank;
    const inside = uv => `
      vec2 detailUv = (${uv} - detailOrigin) / detailSize;
      float detailIn = detailOn * step(0.0, detailUv.x) * step(detailUv.x, 1.0) * step(0.0, detailUv.y) * step(detailUv.y, 1.0);`;
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.detailUniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          'void main() {',
          'uniform sampler2D detailMap;\nuniform vec2 detailOrigin;\nuniform vec2 detailSize;\nuniform float detailOn;\nvoid main() {',
        )
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
          {${inside('vMapUv')}
          diffuseColor *= mix(texture2D(map, vMapUv), texture2D(detailMap, detailUv), detailIn);}
          #endif`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#ifdef USE_EMISSIVEMAP
          {${inside('vEmissiveMapUv')}
          totalEmissiveRadiance *= mix(texture2D(emissiveMap, vEmissiveMapUv), texture2D(detailMap, detailUv), detailIn).rgb;}
          #endif`,
        );
    };
    material.customProgramCacheKey = () => 'detail';
  }

  // Stops tracking a material and frees it.
  untrack(material) {
    if (!material) return;
    this.disposables = this.disposables.filter(m => m !== material);
    for (const group of Object.keys(this.clippable)) this.clippable[group] = this.clippable[group].filter(m => m !== material);
    material.map?.dispose();
    material.dispose();
  }

  // The drop below the ground of a depth's slice at a spacing, the shallowest slice on the ground.
  dropOf(spacing, depth) {
    return sliceDrop(spacing, depth, this.slices[0]?.depth ?? 0);
  }

  /**
   * One slice per layer of the variable shown, `[{ key, depth, label }]` shallowest first: `key` the
   * option it draws, `depth` in cm where it hangs and `label` its name. The slices of another
   * variable are taken down first.
   */
  buildSlices(layers) {
    for (const slice of this.slices) {
      this.scene.remove(slice.group);
      slice.label.element.remove();
      slice.outline.geometry.dispose();
      slice.wall?.geometry.dispose();
      for (const material of [slice.material, slice.outline.material, slice.wallMaterial]) this.untrack(material);
    }
    this.slices = layers.map(({ key, depth, label: name }, index) => {
      const group = new THREE.Group();
      const material = this.track(new THREE.MeshLambertMaterial({ color: theme.disabled, alphaTest: 0.5, side: THREE.DoubleSide }));
      const mesh = new THREE.Mesh(this.geometry, material);
      mesh.userData = { kind: 'slice', depth, key, label: name, index };
      const outline = new THREE.Line(
        lineGeometry(this.edge.map(([x, y]) => [x, this.terrain.heightAt(x, y) + 0.2, -y])),
        this.track(new THREE.LineBasicMaterial({ color: theme.white, transparent: true, opacity: 0.55 })),
      );
      const label = makeLabel(name, () => this.onPick?.(key));
      label.element.classList.add('site3d-depth-label');
      group.add(mesh, outline, label);
      group.visible = false;
      this.scene.add(group);
      return { key, depth, group, mesh, material, outline, label, wall: null };
    });
    this.labelCorner = null;
  }

  buildPositions(positions) {
    const geometry = new THREE.SphereGeometry(DOT_RADIUS, 16, 12);
    // Drawn over the ground and the layers, border and dot in turn, as the 2D map draws its
    // markers over the field, so no surface cuts into a marker. Transparent, so they draw in the
    // same pass as the polygon's fill and the field on it, after them by their render order.
    const overlay = { depthTest: false, depthWrite: false, transparent: true };
    const edge = this.track(new THREE.MeshBasicMaterial({ color: theme.markerEdge, side: THREE.BackSide, ...overlay }), 'basemap');
    this.dotGeometry = geometry;
    this.dots = positions.map(({ id, name, x, y }) => {
      // Unlit, so a dot shows its legend colour as the 2D marker does.
      const dot = new THREE.Mesh(geometry, this.track(new THREE.MeshBasicMaterial({ color: theme.white, ...overlay }), 'basemap'));
      dot.renderOrder = 12;
      const border = new THREE.Mesh(geometry, edge);
      border.scale.setScalar(EDGE_SCALE);
      border.renderOrder = 11;
      dot.add(border);
      dot.position.set(x, this.terrain.heightAt(x, y) + DOT_RADIUS * EDGE_SCALE, -y);
      dot.userData = { kind: 'position', name, id, ground: this.terrain.heightAt(x, y) };
      this.scene.add(dot);
      return dot;
    });
    this.disposables.push(geometry);
  }

  /**
   * Colours the position dots by name: a hex for a value, and white for a name left out, as when
   * the variable has no colours; a dot whose value is null, none in the season and depth shown, is
   * hidden, as the map draws no marker for it. `shown`, a set of sensor ids, keeps only those dots,
   * as the map draws markers only for the chosen variable's sensors.
   */
  setPositionColours(colours, shown = null) {
    this.refreshTapped();
    for (const dot of this.dots) {
      const { name, id } = dot.userData;
      dot.userData.shown = (!shown || shown.has(id)) && colours[name] !== null;
      dot.material.color.set(name in colours ? (colours[name] ?? theme.white) : theme.white);
    }
    this.showDots();
    this.invalidate();
  }

  // The ground's markers show while the layers are off; with them on, each layer carries its own.
  showDots() {
    for (const dot of this.dots) dot.visible = dot.userData.shown !== false && !this.layersShown;
  }

  /** Shows or hides the depth slices, their labels and the probes, which draw the sliced variable only. */
  setLayersShown(shown) {
    this.refreshTapped();
    this.layersShown = shown;
    this.probes.visible = shown;
    this.showDots();
    this.applyMapLook();
    this.layout();
    this.invalidate();
  }

  /** Stands the tower, a geometry in metres with its foot at the origin, where the data places it, else at a point inside the polygon near its centre. */
  setTower(geometry) {
    const material = this.track(new THREE.MeshLambertMaterial({ color: theme.tower }), 'basemap');
    material.clippingPlanes = this.surface.material.clippingPlanes;
    this.tower = new THREE.Mesh(geometry, material);
    const [e, n] = this.towerAt;
    this.tower.position.set(e, this.terrain.heightAt(e, n), -n);
    this.tower.userData = { kind: 'tower', name: 'Tower' };
    this.scene.add(this.tower);
    // While the scene stands in for the map, the map's own tower icon, its foot on the spot.
    const icon = getTowerIcon();
    const holder = document.createElement('div');
    holder.className = 'site3d-tower-icon';
    const image = document.createElement('img');
    image.src = icon.url;
    image.alt = '';
    holder.append(image);
    this.towerIcon = new CSS2DObject(holder);
    this.towerIcon.position.copy(this.tower.position);
    this.towerIcon.userData = { layout: icon, image, scale: null };
    this.scene.add(this.towerIcon);
    this.invalidate();
  }

  // The ground's metres per screen pixel, looking straight down from the camera's distance.
  metresPerPixel() {
    const height = this.container.clientHeight || 1;
    return (2 * this.currentView().radius * Math.tan((FOV / 2) * (Math.PI / 180))) / height;
  }

  // The tower as the map draws it while the layers are off and the view looks straight down: its
  // icon at the map's size for the zoom, or nothing where the map hides it; tilted, or with the
  // layers on, the model.
  placeTowerIcon() {
    if (!this.towerIcon) return;
    const map = !this.layersShown && this.currentView().polar < FLAT;
    const scale = map && this.zoomOf ? towerScale(this.zoomOf(this.metresPerPixel())) : null;
    this.tower.visible = !map;
    this.towerIcon.visible = scale != null;
    const { layout, image } = this.towerIcon.userData;
    if (scale == null || scale === this.towerIcon.userData.scale) return;
    this.towerIcon.userData.scale = scale;
    const [width, height] = layout.size.map(v => v * scale);
    image.width = width;
    image.height = height;
    image.style.left = `${-layout.anchor[0] * scale}px`;
    image.style.top = `${-layout.anchor[1] * scale}px`;
  }

  // The tower keeps its minimum height on screen however far the camera is.
  scaleTower() {
    if (!this.tower) return;
    const distance = this.camera.position.distanceTo(this.tower.position);
    const viewport = this.container.clientHeight || 1;
    this.tower.scale.setScalar(symbolScale(TOWER_HEIGHT, distance, FOV, viewport, TOWER_MIN_PIXELS));
  }

  // The dots, and the markers on the layers, keep the 2D markers' size on screen, each resting on
  // the ground or its layer.
  scaleDots() {
    const viewport = this.container.clientHeight || 1;
    const world = new THREE.Vector3();
    const scaleAt = object => {
      const distance = this.camera.position.distanceTo(object.getWorldPosition(world));
      // The viewport's half height spans distance · tan(fov / 2) at the dot.
      const pixels = (DOT_RADIUS * viewport) / (2 * distance * Math.tan((FOV * Math.PI) / 360));
      return DOT_PIXELS / pixels;
    };
    for (const dot of this.dots ?? []) {
      const scale = scaleAt(dot);
      dot.scale.setScalar(scale);
      dot.position.y = dot.userData.ground + DOT_RADIUS * EDGE_SCALE * scale;
    }
    if (!this.layersShown) return;
    for (const { beads } of this.probeParts ?? []) {
      for (const bead of beads) {
        if (!bead.visible) continue;
        const scale = scaleAt(bead);
        bead.scale.setScalar(scale);
        bead.position.y = bead.userData.base + DOT_RADIUS * EDGE_SCALE * scale;
      }
    }
  }

  // The dot or tower within a few pixels of the pointer on screen, nearest first, so neither has
  // to be hit exactly: a dot within its radius and `slop`, the tower within `towerSlop` of its upright.
  // The hit carries the point it read, `world`, in scene coordinates.
  pickNear(ndc, slop = HOVER_PIXELS, towerSlop = TOWER_HOVER_PIXELS) {
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    const px = (ndc.x + 1) * width / 2;
    const py = (1 - ndc.y) * height / 2;
    const screen = point => {
      const v = point.clone().project(this.camera);
      return v.z > 1 ? null : [(v.x + 1) * width / 2, (1 - v.y) * height / 2];
    };
    let best = null;
    const world = new THREE.Vector3();
    const markers = [...(this.dots ?? []), ...(this.layersShown ? (this.probeParts ?? []).flatMap(p => p.beads) : [])];
    for (const dot of markers) {
      if (!dot.visible) continue;
      if (this.cutActive && this.plane.distanceToPoint(dot.getWorldPosition(world)) < 0) continue;
      const at = screen(dot.getWorldPosition(world));
      if (!at) continue;
      const gap = Math.hypot(at[0] - px, at[1] - py) - MARKER_OUTER_PIXELS;
      if (gap <= slop && (!best || gap < best.gap)) {
        best = { gap, hit: dot.userData, anchor: [at[0], at[1] - MARKER_OUTER_PIXELS + 1.5], world: world.clone() };
      }
    }
    if (this.towerIcon?.visible) {
      const foot = screen(this.towerIcon.position);
      const { layout, scale } = this.towerIcon.userData;
      if (foot) {
        const left = foot[0] - layout.anchor[0] * scale;
        const top = foot[1] - layout.anchor[1] * scale;
        const dx = Math.max(left - px, 0, px - (left + layout.size[0] * scale));
        const dy = Math.max(top - py, 0, py - (top + layout.size[1] * scale));
        const gap = Math.hypot(dx, dy) - slop;
        // The map's label for the tower sits at the icon's top.
        if (gap <= 0 && (!best || gap < best.gap)) {
          best = { gap, hit: this.tower.userData, anchor: [foot[0], top], world: this.towerIcon.position.clone() };
        }
      }
    }
    if (this.tower?.visible) {
      const foot = screen(this.tower.position);
      const top = screen(this.tower.position.clone().add(new THREE.Vector3(0, TOWER_HEIGHT * this.tower.scale.y, 0)));
      if (foot && top) {
        const [dx, dy] = [top[0] - foot[0], top[1] - foot[1]];
        const t = Math.max(0, Math.min(1, ((px - foot[0]) * dx + (py - foot[1]) * dy) / (dx * dx + dy * dy || 1)));
        const gap = Math.hypot(foot[0] + t * dx - px, foot[1] + t * dy - py) - towerSlop;
        if (gap <= 0 && (!best || gap < best.gap)) best = { gap, hit: this.tower.userData, anchor: top, world: this.tower.position.clone() };
      }
    }
    // The anchor is where the 2D map's hover label would sit: above the marker, or over the tower.
    return best && { ...best.hit, anchor: best.anchor, world: best.world };
  }

  canvasTexture(canvas) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return texture;
  }

  /** The basemap drawn over the block, as a canvas spanning the terrain's bounds. */
  /** The polygon's colour, as the 2D map draws the area. */
  setAreaColour(colour) {
    this.areaColour = colour;
    this.applyMapLook();
  }

  // Without the layers the scene draws as the 2D map does: the basemap unlit, so its tiles show as
  // they are, and the polygon filled and outlined in its colour. With them, the ground is lit and
  // the outline white over the slices.
  applyMapLook() {
    const map = !this.layersShown;
    this.polygonFill.visible = map;
    this.polygonFill.material.color.set(this.polygonFill.material.map ? theme.white : this.areaColour);
    this.outline.material.color.set(map ? this.areaColour : theme.white);
    for (const mesh of [this.surface, this.blockAround, this.around]) {
      const material = mesh?.material;
      if (!material?.map) continue;
      // The surroundings dim as the view tilts only behind the layers; without them they keep the map's light.
      const level = mesh === this.surface || map ? 1 : this.shade;
      if (material.emissiveMap !== material.map) {
        material.emissiveMap = material.map;
        material.needsUpdate = true;
      }
      material.color.setScalar(map ? 0 : level);
      material.emissive.setScalar(map ? level : 0);
    }
    this.invalidate();
  }

  /**
   * The field of the variable shown, drawn in place of the polygon's wash while the scene stands in
   * for the map, as the 2D map draws it under its points: RGBA pixels over `grid`, rows from the
   * north, or null for the wash alone; `valueAt(x, y)` reads the field.
   */
  setGroundField(pixels, grid, valueAt = null) {
    this.refreshTapped();
    // Read on hover at a point in the scene's metres while the field shows.
    this.groundValue = pixels ? valueAt : null;
    const material = this.polygonFill.material;
    material.map?.dispose();
    material.map = pixels ? rowsTexture(pixels, grid.width, grid.height, true) : null;
    material.opacity = pixels ? 1 : this.washOpacity();
    material.needsUpdate = true;
    this.applyMapLook();
  }

  // The polygon's wash, unless the basemap draws the site's own elevation there.
  washOpacity() {
    return this.washShown === false ? 0 : AREA_FILL_OPACITY;
  }

  /** Shows or hides the polygon's wash, as the 2D map does for a basemap that draws the site itself. */
  setAreaWash(shown) {
    this.washShown = shown;
    const material = this.polygonFill.material;
    if (!material.map) material.opacity = this.washOpacity();
    this.invalidate();
  }

  setBasemap(canvas) {
    const texture = this.canvasTexture(canvas);
    this.surface.material.map?.dispose();
    for (const mesh of [this.blockAround, this.surface]) {
      mesh.material.map = texture;
      mesh.material.needsUpdate = true;
    }
    this.setShade(this.shade);
  }

  /**
   * Compiles every material's shader and uploads every texture now, slices shown for the while,
   * so the first frames on screen do not stall on them.
   */
  warm() {
    const hidden = this.slices.filter(slice => !slice.group.visible);
    for (const slice of hidden) slice.group.visible = true;
    this.renderer.compile(this.context, this.camera);
    this.renderer.compile(this.scene, this.camera);
    for (const slice of hidden) slice.group.visible = false;
    for (const root of [this.context, this.scene]) {
      root.traverse(o => {
        for (const key of ['map', 'alphaMap']) {
          const texture = o.material?.[key];
          if (texture) this.renderer.initTexture(texture);
        }
      });
    }
  }

  /** The basemap drawn over the surroundings, as a canvas spanning their bounds. */
  setSurroundingsBasemap(canvas) {
    this.around.material.map?.dispose();
    this.around.material.map = this.canvasTexture(canvas);
    this.around.material.needsUpdate = true;
    this.setShade(this.shade);
  }

  /** The ground the view on screen needs the finer tiles for, as a zoom and a local box, or null for none. */
  detailWanted() {
    if (!this.detail) return null;
    const { target, radius, polar } = this.currentView();
    return detailView({
      target: [target.x, -target.z],
      distance: radius,
      polar,
      fov: FOV,
      screen: { width: this.container.clientWidth || 1, height: this.container.clientHeight || 1 },
      lat: this.lat,
      ground: this.groundBox,
      maxZoom: this.detail.maxZoom(),
      baseZoom: this.detail.baseZoom,
      maxPixels: DETAIL_PIXELS,
    });
  }

  /** Asks for the detail of the view as it is once it has rested; a load for an earlier view is abandoned. */
  scheduleDetail() {
    if (!this.detail || this.disposed) return;
    this.detailRequest++;
    clearTimeout(this.detailTimer);
    this.detailTimer = setTimeout(() => this.refreshDetail(), DETAIL_SETTLE_MS);
  }

  async refreshDetail() {
    if (this.disposed) return;
    // Still moving by hand or by flight: wait for it to rest.
    if (this.dragging || this.flight) {
      this.scheduleDetail();
      return;
    }
    const request = this.detailRequest;
    const wanted = this.detailWanted();
    if (!needsDetail(this.detailShown, wanted)) return;
    if (!wanted) {
      this.setDetail(null);
      return;
    }
    const [west, south, east, north] = wanted.bounds;
    const [x0, y0] = mercator(...this.terrain.frame.toLonLat(west, south));
    const [x1, y1] = mercator(...this.terrain.frame.toLonLat(east, north));
    const [gx0, gy0, gx1, gy1] = this.groundMercator;
    const bounds = [Math.max(x0, gx0), Math.max(y0, gy0), Math.min(x1, gx1), Math.min(y1, gy1)];
    const canvas = await this.detail.draw(bounds, wanted.zoom);
    if (request !== this.detailRequest || this.disposed) return;
    this.setDetail(canvas, wanted, bounds);
  }

  /** Shows a canvas of Web Mercator `bounds` over the surroundings' base, in place of the one shown, or none with null. */
  setDetail(canvas, wanted = null, bounds = null) {
    const old = this.detailTexture;
    const uniforms = this.detailUniforms;
    if (canvas) {
      const texture = this.canvasTexture(canvas);
      this.renderer.initTexture(texture);
      const [x0, y0, x1, y1] = this.groundMercator;
      uniforms.detailMap.value = texture;
      uniforms.detailOrigin.value.set((bounds[0] - x0) / (x1 - x0), (bounds[1] - y0) / (y1 - y0));
      uniforms.detailSize.value.set((bounds[2] - bounds[0]) / (x1 - x0), (bounds[3] - bounds[1]) / (y1 - y0));
      uniforms.detailOn.value = 1;
      this.detailTexture = texture;
    } else {
      uniforms.detailMap.value = this.detailBlank;
      uniforms.detailOn.value = 0;
      this.detailTexture = null;
    }
    this.detailShown = canvas ? wanted : null;
    old?.dispose();
    this.invalidate();
  }

  /**
   * The slices' rasters and the probes: `rasters` RGBA rows per depth over `grid`, `fields` the
   * value functions they were painted from, `colour` value → [r, g, b], and `probes` the
   * positions with readings, [{ name, x, y, values }].
   */
  setRasters({ rasters, grid, fields, colour, probes, slices }) {
    this.refreshTapped();
    this.phoneFlat = null;
    this.fields = fields;
    this.colour = colour;
    const keys = layers => layers.map(l => `${l.key}:${l.depth}`).join('|');
    if (keys(slices) !== keys(this.slices)) this.buildSlices(slices);
    this.slices.forEach((slice, k) => {
      slice.material.map?.dispose();
      slice.material.map = rowsTexture(rasters[k], grid.width, grid.height, true);
      slice.material.needsUpdate = true;
      if (slice.wall) {
        slice.group.remove(slice.wall);
        slice.wall.geometry.dispose();
      }
      slice.wall = new THREE.Mesh(
        wallGeometry(this.edge, this.terrain.heightAt, SLICE_SLAB, (x, y) => {
          const value = fields[k](x, y);
          return channels(Number.isFinite(value) && colour(value));
        }),
        slice.wallMaterial ?? (slice.wallMaterial = this.track(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))),
      );
      slice.group.add(slice.wall);
    });
    this.buildProbes(probes);
    if (this.cut) this.setCut(this.cut);
    this.applySelection();
    this.invalidate();
  }

  // Each position with the layers on: the map's marker on every layer, coloured by its value there,
  // none where it has no value, joined by a thin rod from the shallowest layer to the deepest.
  buildProbes(probes) {
    const shared = new Set([this.probeRodMaterial, this.probeEdge]);
    for (const child of [...this.probes.children]) {
      this.probes.remove(child);
      child.traverse(o => o.isMesh && !shared.has(o.material) && o.material.dispose());
    }
    this.probeRodMaterial ??= this.track(new THREE.MeshLambertMaterial({ color: theme.probe }));
    this.probeRod ??= new THREE.CylinderGeometry(0.35, 0.35, 1, 10);
    this.probeEdge ??= this.track(new THREE.MeshBasicMaterial({ color: theme.markerEdge, side: THREE.BackSide }));
    this.probeParts = probes.map(probe => {
      const group = new THREE.Group();
      group.position.set(probe.x, this.terrain.heightAt(probe.x, probe.y), -probe.y);
      const rod = new THREE.Mesh(this.probeRod, this.probeRodMaterial);
      const beads = this.slices.map(({ depth, key }, k) => {
        const value = probe.values[k];
        // Unlit, so a marker shows its legend colour as the map's does.
        const material = new THREE.MeshBasicMaterial({ color: channels(Number.isFinite(value) && this.colour(value)) });
        material.clippingPlanes = this.cutActive ? [this.plane] : [];
        const bead = new THREE.Mesh(this.dotGeometry, material);
        const border = new THREE.Mesh(this.dotGeometry, this.probeEdge);
        border.scale.setScalar(EDGE_SCALE);
        bead.add(border);
        bead.userData = { kind: 'probe', name: probe.name, depth, key, value, valued: Number.isFinite(value), base: 0 };
        return bead;
      });
      group.add(rod, ...beads);
      this.probes.add(group);
      return { rod, beads };
    });
    this.layout();
  }

  /** Highlights the slice at a depth in cm; the others are dimmed. */
  setSelectedDepth(depth) {
    this.refreshTapped();
    this.depth = depth;
    this.applySelection();
    this.invalidate();
  }

  // The ground and each slice, with its depth (the ground's is 0) and the materials that fade when it peels.
  peelLayers() {
    return [
      { depth: 0, materials: this.groundMaterials },
      ...this.slices.map(s => ({ depth: s.depth, materials: [s.material, s.wallMaterial].filter(Boolean) })),
    ];
  }

  // Each frame the layers above the picked depth, the ground among them, fade a step towards
  // faint so it shows whole; the others come back to solid. Whether any layer moved.
  stepPeel() {
    let moved = false;
    for (const { depth, materials } of this.peelLayers()) {
      const target = this.depth != null && depth < this.depth ? PEELED : 1;
      for (const material of materials) {
        const now = material.userData.peel ?? 1;
        if (now === target) continue;
        const next = now < target ? Math.min(target, now + PEEL_STEP) : Math.max(target, now - PEEL_STEP);
        moved = true;
        material.userData.peel = next;
        this.applyOpacity(material);
      }
    }
    return moved;
  }

  // A material's opacity, from its peel.
  applyOpacity(material) {
    const opacity = material.userData.peel ?? 1;
    material.transparent = opacity < 1;
    material.depthWrite = opacity === 1;
    material.opacity = opacity;
    // An alpha-masked layer keeps its edge as it fades: the mask cut-off falls with the opacity.
    if (material.alphaTest > 0) material.alphaTest = 0.5 * opacity;
    material.needsUpdate = true;
  }

  applySelection() {
    for (const slice of this.slices) {
      const selected = slice.depth === this.depth;
      slice.material.color.setScalar(selected || this.depth == null ? 1 : DIMMED);
      slice.outline.material.opacity = selected ? 1 : 0.5;
      slice.outline.material.color.set(selected ? theme.accentText : theme.white);
      slice.label.element.classList.toggle('selected', selected);
    }
  }

  /** The vertical spacing of the slices, in metres per 10 cm of depth. */
  setSpacing(spacing) {
    this.spacing = spacing;
    this.layout();
    this.invalidate();
  }

  layout() {
    const { spacing } = this;
    // Flat, the deeper slices would lie in the top one, so only the top one shows until the view tilts.
    const shown = spacing > 0.3;
    const top = this.slices[0]?.depth;
    const showing = depth => this.layersShown && (depth === top || shown);
    for (const slice of this.slices) {
      slice.group.position.y = SURFACE_LIFT - this.dropOf(spacing, slice.depth);
      slice.group.visible = showing(slice.depth);
      slice.label.visible = slice.group.visible;
    }
    const bottom = -this.dropOf(spacing, this.slices.at(-1)?.depth ?? 0) - SLICE_SLAB;
    for (const { rod, beads } of this.probeParts ?? []) {
      const shownBeads = beads.filter((_, k) => showing(this.slices[k].depth));
      const length = -bottom - SLICE_SLAB;
      rod.visible = shownBeads.length > 1 && length > 0.05;
      rod.scale.y = Math.max(length, 0.01);
      rod.position.y = SURFACE_LIFT - length / 2;
      beads.forEach((bead, k) => {
        bead.userData.base = SURFACE_LIFT - this.dropOf(spacing, this.slices[k].depth);
        bead.position.y = bead.userData.base;
        bead.visible = bead.userData.valued && showing(this.slices[k].depth);
      });
    }
    if (this.curtain) this.layoutCurtain();
  }

  /** The share of their colour the block's edges and the surroundings are drawn at, once they carry a basemap. */
  setShade(shade) {
    this.shade = shade;
    this.applyMapLook();
  }

  /** The slices' spacing at full tilt, in metres per 10 cm of depth. */
  chooseSpacing(spacing) {
    this.chosenSpacing = spacing;
    this.phoneFlat = null;
    this.invalidate();
  }

  /**
   * The cross-section, or null for none: `{ cutAt, angle, offset }`. `cutAt(angle)` gives the cut
   * line at a direction in degrees, with the samples along the block and along the landscape,
   * `{ line, samples, profile, landscape }`, `profile` the samples across the polygon alone; `offset` is how far it lies from the polygon's centre, as a
   * share of its reach. The basemap, terrain, slices and probes on the camera's side are cut away.
   */
  setCut(cut) {
    this.cut = cut;
    this.clearCut();
    this.cutActive = false;
    this.invalidate();
    if (!cut) {
      this.onCutSamples?.(null);
      return;
    }
    this.stepCut();
  }

  clearCut() {
    const drop = (root, part) => {
      if (!part) return;
      root.remove(part);
      part.traverse(o => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
    };
    drop(this.scene, this.curtain?.group);
    drop(this.context, this.landscapeFace);
    this.curtain = null;
    this.landscapeFace = null;
    this.showCutHandles(false);
    this.clipWith(false);
  }

  clipWith(on) {
    const planes = on ? [this.plane] : [];
    for (const material of [...this.clippable.basemap, ...this.clippable.layers]) material.clippingPlanes = planes;
    this.probes.traverse(o => {
      if (o.isMesh) o.material.clippingPlanes = planes;
    });
  }

  // The cut: the plane, its handles, the layers' cut face and the landscape's, and the profile.
  buildCut() {
    this.clearCut();
    const { line, samples, profile, landscape } = this.cut.cutAt(this.cut.angle);
    this.onCutSamples?.(line ? profile : null);
    if (!line) return;
    this.placePlane(line);
    this.placeHandles(line);
    this.showCutHandles(true);
    this.clipWith(true);
    this.curtain = this.buildCurtain(samples);
    this.scene.add(this.curtain.group);
    this.layoutCurtain();
    if (landscape) {
      this.landscapeFace = this.buildLandscapeFace(landscape);
      this.context.add(this.landscapeFace);
    }
  }

  // The cutting plane on a cut line, its kept side away from the camera.
  placePlane(line) {
    const [nx, ny] = line.normal;
    const [fx, fy] = line.from;
    this.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(nx, 0, -ny), new THREE.Vector3(fx, 0, -fy));
    if (this.plane.distanceToPoint(this.camera.position) > 0) this.plane.negate();
  }

  /**
   * The handles on the cut's stretch over the polygon: two move handles, dragged over the ground
   * to slide the cut nearer or further, and a turn handle at each end, dragged round to turn the
   * cut about the middle of the stretch. Each is a slider for the keyboard too.
   */
  buildCutHandles() {
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const raycaster = new THREE.Raycaster();
    // Where the pointer meets the level plane through the grabbed handle, in local metres.
    const groundAt = event => {
      const box = this.renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        -((event.clientY - box.top) / box.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, this.camera);
      const hit = raycaster.ray.intersectPlane(ground, new THREE.Vector3());
      return hit && [hit.x, -hit.z];
    };
    const handle = ({ kind, label, title, icon, min, max, grab, drag, key }) => {
      const element = document.createElement('div');
      element.className = `site3d-cut-handle site3d-cut-${kind}`;
      element.tabIndex = 0;
      element.title = title;
      element.setAttribute('role', 'slider');
      element.setAttribute('aria-label', label);
      element.setAttribute('aria-valuemin', String(min));
      element.setAttribute('aria-valuemax', String(max));
      element.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`;
      const object = new CSS2DObject(element);
      object.visible = false;
      object.userData = { icon: element.firstChild, turn: null };
      let held = null;
      const press = event => {
        if (!this.steering || this.flight || event.button > 0 || !this.cut) return;
        event.preventDefault();
        event.stopPropagation();
        element.focus();
        ground.constant = -object.position.y;
        const at = groundAt(event);
        if (!at) return;
        element.setPointerCapture(event.pointerId);
        held = { pointer: event.pointerId, ...grab(at) };
        this.dragging = true;
        this.onHover?.(null);
        this.container.classList.add('site3d-cut-dragging');
      };
      const move = event => {
        if (event.pointerId !== held?.pointer || !this.cut) return;
        const at = groundAt(event);
        if (at) drag(at, held, event);
      };
      const release = event => {
        if (event.pointerId !== held?.pointer) return;
        held = null;
        this.dragging = false;
        if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
        this.container.classList.remove('site3d-cut-dragging');
        this.invalidate();
      };
      const keys = event => {
        const step = { ArrowUp: 1, ArrowRight: 1, PageUp: 4, ArrowDown: -1, ArrowLeft: -1, PageDown: -4 }[event.key];
        if (!step || !this.cut) return;
        event.preventDefault();
        event.stopPropagation();
        key(step);
      };
      element.addEventListener('pointerdown', press);
      element.addEventListener('pointermove', move);
      element.addEventListener('pointerup', release);
      element.addEventListener('pointercancel', release);
      element.addEventListener('keydown', keys);
      this.scene.add(object);
      return object;
    };

    // Moving keeps the direction and puts the cut through the pointer.
    const mover = () =>
      handle({
        kind: 'move',
        label: 'Cut position',
        title: 'Drag to move the cross-section',
        icon: MOVE_ICON,
        min: -100,
        max: 100,
        grab: () => ({}),
        drag: at => this.moveCut(this.cut.angle, offsetThrough(this.centre, at, this.cut.angle) / this.reach),
        key: step => this.moveCut(this.cut.angle, this.cut.offset + step * MOVE_KEY_STEP),
      });
    // Turning keeps the middle of the stretch on the cut; the direction keeps the angle between the
    // pointer and the cut it had when grabbed, so the cut does not jump to the pointer.
    const turner = () =>
      handle({
        kind: 'turn',
        label: 'Cut direction',
        title: 'Drag to turn the cross-section; hold Shift to snap',
        icon: TURN_ICON,
        min: 0,
        max: 359,
        grab: at => ({ pivot: this.cutPivot, lag: bearing(this.cutPivot, at) - this.cut.angle }),
        drag: (at, { pivot, lag }, event) => {
          if (Math.hypot(at[0] - pivot[0], at[1] - pivot[1]) < 1) return;
          let angle = bearing(pivot, at) - lag;
          if (event.shiftKey) angle = Math.round(angle / TURN_SNAP) * TURN_SNAP;
          this.turnCut(angle, pivot);
        },
        key: step => this.turnCut(this.cut.angle + step * TURN_KEY_STEP, this.cutPivot),
      });
    this.moveHandles = MOVE_SHARES.map(mover);
    this.turnHandles = [turner(), turner()];
    this.cutHandles = [...this.moveHandles, ...this.turnHandles];
  }

  showCutHandles(on) {
    for (const object of this.cutHandles) object.visible = on;
  }

  moveCut(angle, offset) {
    const share = Math.min(1, Math.max(-1, offset));
    const turned = ((angle % 360) + 360) % 360;
    if (Math.abs(share - this.cut.offset) > 1e-4 || Math.abs(turned - this.cut.angle) > 1e-3) {
      this.onCut?.({ angle: turned, offset: share });
    }
  }

  turnCut(angle, pivot) {
    this.moveCut(angle, offsetThrough(this.centre, pivot, angle) / this.reach);
  }

  // The handles on the stretch of the cut line over the polygon, or on the whole line when it
  // misses the polygon, just above the ground; the middle of the stretch is what the cut turns about.
  placeHandles(line) {
    const [fx, fy] = line.from;
    const [tx, ty] = line.to;
    const [enter, leave] = ringSpan(this.ring, line.from, line.to) ?? [0, 1];
    const at = t => [fx + (tx - fx) * t, fy + (ty - fy) * t];
    const place = (object, [e, n]) => object.position.set(e, this.terrain.heightAt(e, n) + HANDLE_LIFT, -n);
    this.cutNormal = line.normal;
    this.cutPivot = at((enter + leave) / 2);
    this.cutEnds = [at(enter), at(leave)];
    MOVE_SHARES.forEach((share, k) => place(this.moveHandles[k], at(enter + (leave - enter) * share)));
    place(this.turnHandles[0], at(enter));
    place(this.turnHandles[1], at(leave));
    const offset = String(Math.round(this.cut.offset * 100));
    const angle = Math.round(this.cut.angle) % 360;
    for (const object of this.moveHandles) object.element.setAttribute('aria-valuenow', offset);
    for (const object of this.turnHandles) {
      object.element.setAttribute('aria-valuenow', String(angle));
      object.element.setAttribute('aria-valuetext', `${angle} degrees`);
    }
  }

  // The move handles' arrows point along the cut's normal as the screen shows it there.
  aimMoveHandles() {
    if (!this.cutNormal) return;
    const [nx, ny] = this.cutNormal;
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    for (const object of this.moveHandles) {
      if (!object.visible) continue;
      const a = object.position.clone().project(this.camera);
      const b = object.position.clone().add(new THREE.Vector3(nx, 0, -ny)).project(this.camera);
      const degrees = (Math.atan2(-(b.y - a.y) * height, (b.x - a.x) * width) * 180) / Math.PI;
      const { icon, turn } = object.userData;
      if (turn != null && Math.abs(degrees - turn) < 0.5) continue;
      object.userData.turn = degrees;
      icon.style.transform = `rotate(${degrees}deg)`;
    }
  }

  // The depth labels sit beside the slices' right-hand edge as the screen shows it, on the part the
  // cut keeps, so they stay by the slices whichever way the view faces.
  placeDepthLabels() {
    const point = new THREE.Vector3();
    const best = labelCorner({
      ring: this.ring,
      ends: this.cutActive ? this.cutEnds : [],
      kept: ([e, n]) => !this.cutActive || this.plane.distanceToPoint(point.set(e, 0, -n)) >= 0,
      screenX: ([e, n]) => point.set(e, this.terrain.heightAt(e, n), -n).project(this.camera).x,
    });
    if (!best || best === this.labelCorner) return;
    this.labelCorner = best;
    const [e, n] = best;
    for (const slice of this.slices) slice.label.position.set(e, this.terrain.heightAt(e, n), -n);
  }

  // On the phone layout a depth label that would run past the view's right edge stands to the left
  // of its point instead.
  keepLabelsOnScreen() {
    const width = this.container.clientWidth || 1;
    for (const { label } of this.slices) {
      if (!label.visible) continue;
      const at = label.position.clone().project(this.camera);
      const x = ((at.x + 1) * width) / 2;
      const left = x + label.element.offsetWidth + LABEL_EDGE > width;
      if (left === label.element.classList.contains('site3d-label-left')) continue;
      label.element.classList.toggle('site3d-label-left', left);
      label.center.set(left ? 1 : 0, 0.5);
    }
  }

  // The cut shows once the view tilts and goes as it flattens. Whether it showed or hid.
  stepCut() {
    if (!this.cut) return false;
    const { polar } = this.currentView();
    if (polar <= (this.cutActive ? CUT_OFF_TILT : CUT_ON_TILT)) {
      // Looking straight down there is no side to cut away: the cut waits for the view to tilt.
      if (!this.cutActive) return false;
      this.clearCut();
      this.cutActive = false;
      this.onCutSamples?.(null);
      return true;
    }
    if (this.cutActive) return false;
    this.cutActive = true;
    this.buildCut();
    return true;
  }

  // The landscape's cut face, outside the polygon: soil from the ground down to a floor below the
  // lowest ground along the line, so the cut reads as a slice through solid land.
  buildLandscapeFace(samples) {
    const floor = Math.min(...samples.map(s => s.ground)) - LANDSCAPE_FLOOR;
    const positions = new Float32Array(samples.length * 6);
    const colours = new Float32Array(samples.length * 6);
    samples.forEach((s, c) => {
      positions.set([s.x, s.ground, -s.y, s.x, floor, -s.y], c * 6);
      colours.set([SOIL.r, SOIL.g, SOIL.b, SOIL_DEEP.r, SOIL_DEEP.g, SOIL_DEEP.b], c * 6);
    });
    const index = [];
    for (let c = 0; c < samples.length - 1; c++) {
      if (samples[c].inside || samples[c + 1].inside) continue;
      index.push(2 * c, 2 * c + 1, 2 * c + 2, 2 * c + 2, 2 * c + 1, 2 * c + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geometry.setIndex(index);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    group.add(new THREE.Line(
      lineGeometry(samples.map(s => [s.x, s.ground + 0.5, -s.y])),
      new THREE.LineBasicMaterial({ color: theme.white }),
    ));
    return group;
  }

  // The cut face: a soil band under the ground along the whole line and, inside the polygon, a
  // band at each slice's drop coloured by that depth alone, the gaps between them left open.
  buildCurtain(samples) {
    const group = new THREE.Group();
    const grounds = Float32Array.from(samples, s => s.ground);
    const strip = (included, topColour, bottomColour) => {
      const positions = new Float32Array(samples.length * 6);
      const colours = new Float32Array(samples.length * 6);
      samples.forEach((s, c) => {
        const top = topColour(s);
        const bottom = bottomColour(s);
        positions.set([s.x, s.ground, -s.y, s.x, s.ground, -s.y], c * 6);
        colours.set([top.r, top.g, top.b, bottom.r, bottom.g, bottom.b], c * 6);
      });
      const index = [];
      for (let c = 0; c < samples.length - 1; c++) {
        if (!included(samples[c]) || !included(samples[c + 1])) continue;
        const a = 2 * c;
        index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      geometry.setIndex(index);
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      group.add(mesh);
      return mesh;
    };
    const soil = strip(s => !s.inside, () => SOIL, () => SOIL_DEEP);
    const bands = this.slices.map(({ depth }, k) => {
      const colourOf = s => channels(Number.isFinite(s.values[k]) && this.colour(s.values[k]));
      return { depth, mesh: strip(s => s.inside, colourOf, s => colourOf(s).multiplyScalar(0.7)) };
    });
    group.add(new THREE.Line(
      lineGeometry(samples.map(s => [s.x, s.ground + 0.25, -s.y])),
      new THREE.LineBasicMaterial({ color: theme.white }),
    ));
    return { group, grounds, soil, bands };
  }

  layoutCurtain() {
    const { spacing } = this;
    const { grounds, soil, bands } = this.curtain;
    const shown = spacing > 0.3;
    const place = (mesh, top, thickness) => {
      const positions = mesh.geometry.getAttribute('position');
      grounds.forEach((g, c) => {
        positions.setY(2 * c, g - top);
        positions.setY(2 * c + 1, g - top - thickness);
      });
      positions.needsUpdate = true;
      mesh.geometry.computeBoundingSphere();
    };
    place(soil, 0, GROUND_SLAB);
    for (const { depth, mesh } of bands) {
      place(mesh, this.dropOf(spacing, depth) - SURFACE_LIFT, SLICE_SLAB);
      mesh.visible = depth === this.slices[0]?.depth || shown;
    }
  }

  // --- Camera ---

  /** The view straight down on a point of the ground, framing `height` metres north to south. */
  topDownView([e, n], height) {
    return {
      target: new THREE.Vector3(e, this.terrain.heightAt(e, n), -n),
      radius: height / 2 / Math.tan((FOV / 2) * (Math.PI / 180)),
      polar: 0.0001,
      azimuth: 0,
    };
  }

  /** The oblique view of the polygon and its slices at the chosen spacing, facing `azimuth` where bars frame it. */
  obliqueView(azimuth = OBLIQUE.azimuth) {
    const top = this.terrain.high;
    const bottom = this.terrain.low - this.dropOf(this.chosenSpacing, this.slices.at(-1)?.depth ?? 0);
    const vertical = (FOV * Math.PI) / 180;
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * this.camera.aspect);
    const inset = this.insets?.();
    if (inset && (inset.top || inset.bottom)) return this.obliqueViewBetween(top, bottom, inset, azimuth);
    const radius = Math.hypot(this.reach, (top - bottom) / 2) / Math.sin(Math.min(vertical, horizontal) / 2);
    return {
      target: new THREE.Vector3(this.centre[0], (top + bottom) / 2, -this.centre[1]),
      radius: radius * 0.92,
      ...OBLIQUE,
    };
  }

  // The oblique view framed in the band between bars reaching `inset.top` and `inset.bottom` px into
  // the view: fitted to the band's height, and its target moved so the site's middle sits in the
  // band's middle.
  obliqueViewBetween(top, bottom, inset, azimuth) {
    const height = this.container.clientHeight || 1;
    const share = Math.max(0.25, (height - inset.top - inset.bottom) / height);
    const half = Math.tan((FOV * Math.PI) / 360);
    const vertical = 2 * Math.atan(half * share);
    const horizontal = 2 * Math.atan(half * this.camera.aspect);
    const radius = (0.92 * Math.hypot(this.reach, (top - bottom) / 2)) / Math.sin(Math.min(vertical, horizontal) / 2);
    const { polar } = OBLIQUE;
    // The screen's up in the scene, for a camera at this polar angle and azimuth.
    const up = new THREE.Vector3(-Math.cos(polar) * Math.sin(azimuth), Math.sin(polar), -Math.cos(polar) * Math.cos(azimuth));
    const metresPerPixel = (2 * radius * half) / height;
    const target = new THREE.Vector3(this.centre[0], (top + bottom) / 2, -this.centre[1]);
    target.addScaledVector(up, (metresPerPixel * (inset.top - inset.bottom)) / 2);
    return { target, radius, polar, azimuth };
  }

  /** The current view tilted to `polar`, about the same point. */
  tiltedView(polar) {
    return { ...this.currentView(), polar };
  }

  /** The current view turned north up and flat, about the point on the ground under its centre. */
  flatView() {
    const view = this.currentView();
    const e = view.target.x;
    const n = -view.target.z;
    return { ...view, target: new THREE.Vector3(e, this.terrain.heightAt(e, n), -n), polar: 0.0001, azimuth: 0 };
  }

  /** Whether the view is flat and north up already, so handing back to the map needs no flight. */
  isFlat() {
    const { polar, azimuth } = this.currentView();
    return polar < FLAT && Math.abs(turn(azimuth, 0)) < 0.02;
  }

  /**
   * Where the view looks, for the map to take over: the longitude and latitude under its centre
   * and the ground metres one pixel spans there.
   */
  groundView() {
    const { target, radius } = this.currentView();
    const [lon, lat] = this.terrain.frame.toLonLat(target.x, -target.z);
    const height = 2 * radius * Math.tan((FOV / 2) * (Math.PI / 180));
    return { lon, lat, metresPerPixel: height / (this.container.clientHeight || 1) };
  }

  currentView() {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    return { target: this.controls.target.clone(), radius: spherical.radius, polar: spherical.phi, azimuth: spherical.theta };
  }

  applyView({ target, radius, polar, azimuth }) {
    this.controls.target.copy(target);
    this.camera.position.copy(target).add(new THREE.Vector3().setFromSphericalCoords(radius, polar, azimuth));
    this.camera.lookAt(target);
  }

  /** Jumps to a view. */
  show(view) {
    this.applyView(view);
    this.controls.update();
    this.invalidate();
  }

  /** Flies from the current view to another, then calls `done`; the controls wait meanwhile. */
  flyTo(view, done, ms = FLY_MS) {
    this.controls.enabled = false;
    this.flight = { from: this.currentView(), to: view, start: performance.now(), ms, done };
    this.invalidate();
  }

  // One step of the flight; the flight always moves the view.
  stepFlight(now) {
    const { from, to, start, ms, done } = this.flight;
    const t = Math.min(1, (now - start) / ms);
    this.applyView(blendViews(from, to, ease(t)));
    if (t < 1) return;
    this.flight = null;
    this.controls.enabled = this.steering;
    this.controls.update();
    done?.();
  }

  /** Lets the user steer once the view has opened; off while it hands back to the map. */
  setSteering(on) {
    this.steering = on;
    if (on) this.pastGround = false;
    else this.setTapped(null);
    this.controls.enabled = on && !this.flight;
    this.invalidate();
  }

  /** Turns, tilts and zooms by steps: `turn` and `tilt` in radians, `zoom` a factor on the distance. */
  nudge({ turn: by = 0, tilt = 0, zoom = 1 }) {
    if (!this.steering || this.flight) return;
    const view = this.currentView();
    this.applyView({
      ...view,
      azimuth: view.azimuth + by,
      polar: Math.min(this.tiltLimit(view.radius), Math.max(FLAT_POLAR, view.polar + tilt)),
      radius: Math.min(this.maxDistance, Math.max(MIN_DISTANCE, view.radius * zoom)),
    });
    this.controls.update();
    this.invalidate();
  }

  /**
   * The distance from which the view is flat when tilting as you zoom: the map's flat zoom, or on
   * the phone layout at least PHONE_FLAT_SHARE times the oblique view's distance.
   */
  flatDistance() {
    if (!isPhone()) return this.flat;
    this.phoneFlat ??= Math.max(this.flat, PHONE_FLAT_SHARE * this.obliqueView().radius);
    return this.phoneFlat;
  }

  /** The tilt that goes with a distance when tilting as you zoom: flat at the flat distance, full a span closer. */
  tiltFor(radius) {
    const flat = this.flatDistance();
    return TILTED * smooth(clamp01((flat - radius) / (flat * (1 - TILT_SPAN))));
  }

  /**
   * Turns the 3D layers on or off; the view tilts by hand either way. On, a flat view flies to the
   * oblique view so the slices show, and the tilt follows the zoom; off, the view stays where it is
   * and only a hand tilts it.
   */
  setLayers(on) {
    this.layers = on;
    this.manual = false;
    this.controls.maxPolarAngle = maxTilt(this.currentView().radius);
    if (on && this.currentView().polar < FLAT) this.flyTo({ ...this.obliqueView(this.currentView().azimuth), azimuth: this.currentView().azimuth }, null);
  }

  /** The most the view tilts at a distance, by hand or with the zoom, layers on or off. */
  tiltLimit(distance) {
    return maxTilt(distance);
  }

  /** Flies back to the opening view of the site, turned north up; the tilt follows the zoom again. */
  resetView() {
    if (!this.steering || this.flight) return;
    this.manual = false;
    this.flyTo(this.layers ? { ...this.obliqueView(0), azimuth: 0 } : { ...this.flatView(), azimuth: 0 }, null, RESET_MS);
  }

  // The slices drop and the surroundings dim as the view tilts; the compass follows the camera.
  // Whether the tilt eased or the slices or the surroundings changed.
  followTilt() {
    let moved = this.tiltWithZoom();
    const { radius, polar, azimuth } = this.currentView();
    this.controls.maxPolarAngle = this.tiltLimit(radius);
    const k = smooth(clamp01(polar / TILTED));
    const spacing = this.chosenSpacing * k;
    if (Math.abs(spacing - this.spacing) > 0.01) {
      this.setSpacing(spacing);
      moved = true;
    }
    const shade = lerp(1, BASEMAP_SHARE, k);
    if (Math.abs(shade - this.shade) > 0.002) {
      this.setShade(shade);
      moved = true;
    }
    if (!this.compass || Math.abs(this.compass[0] - azimuth) > 0.003 || Math.abs(this.compass[1] - polar) > 0.003) {
      this.compass = [azimuth, polar];
      this.onCompass?.(azimuth, polar);
    }
    return moved;
  }

  // The tilt eases towards the one for the distance as the view zooms, until the user tilts by
  // hand; zooming back out past the flat distance lets it follow the zoom again. Whether it eased.
  tiltWithZoom() {
    if (!this.steering || this.flight || !this.layers) return false;
    const view = this.currentView();
    if (this.dragging) {
      if (this.autoPolar != null && Math.abs(view.polar - this.autoPolar) > 0.03) this.manual = true;
      return false;
    }
    if (view.radius > this.flatDistance()) this.manual = false;
    if (this.manual) return false;
    const gap = this.tiltFor(view.radius) - view.polar;
    if (Math.abs(gap) < TILT_REST) return false;
    const polar = view.polar + gap * TILT_EASE;
    this.applyView({ ...view, polar });
    this.autoPolar = polar;
    return true;
  }

  // --- Frame, pointer and size ---

  // One frame: each source steps and says whether it moved, and the decision on drawing and on
  // another frame is `frameDecision`'s. Changes the steps make to the scene are drawn in this
  // frame, so they do not ask for another.
  frame() {
    const now = performance.now();
    const flight = Boolean(this.flight);
    let controls = false;
    if (flight) {
      this.stepFlight(now);
      this.scheduleDetail();
    } else controls = this.controls.update();
    const tilt = this.followTilt();
    this.checkGround();
    const peel = this.stepPeel();
    const cut = this.stepCut();
    this.pickHover(now);
    const requested = this.requested;
    this.requested = false;
    const { draw, again } = frameDecision({
      requested,
      controls,
      flight,
      tilt,
      peel,
      cut,
      hover: Boolean(this.pointer?.moved),
    });
    if (!again) this.rest();
    if (draw) this.draw();
  }

  /**
   * The distance at which the phone layout hands over: where the view's narrower side spans the
   * ground's narrower extent. A tall screen's long side crosses the ground's edge much sooner,
   * so it is the narrow side that says the view has been zoomed out past the site.
   */
  leaveDistance() {
    const aspect = (this.container.clientWidth || 1) / (this.container.clientHeight || 1);
    const [west, south, east, north] = this.groundBox;
    return Math.min(east - west, north - south) / 2 / (Math.tan((FOV / 2) * (Math.PI / 180)) * Math.min(1, aspect));
  }

  // How far out the view zooms: past the hand-over distance, the phone layout's or the footprint's.
  distanceLimit() {
    return isPhone() ? Math.max(this.wideDistance, PHONE_LEAVE_REACH * this.leaveDistance()) : this.wideDistance;
  }

  // On the phone layout the view's middle stays over the ground, so a move of the fingers never
  // carries it off the site's surroundings, nor hands it over.
  keepOverGround() {
    const [west, south, east, north] = this.groundBox;
    const inset = (PHONE_GROUND_INSET * Math.min(east - west, north - south)) / 2;
    const { target } = this.controls;
    const x = Math.min(east - inset, Math.max(west + inset, target.x));
    const z = -Math.min(north - inset, Math.max(south + inset, -target.z));
    if (x === target.x && z === target.z) return;
    const shift = new THREE.Vector3(x - target.x, 0, z - target.z);
    target.add(shift);
    this.camera.position.add(shift);
  }

  // Hands the view over once, as the flat ground it sees crosses the surroundings' edge; on the
  // phone layout, once the view zooms out past `leaveDistance`.
  checkGround() {
    if (!this.steering || this.flight || this.pastGround || !this.onPastGround) return;
    const { target, radius } = this.currentView();
    if (isPhone()) {
      this.keepOverGround();
      if (radius < this.leaveDistance()) return;
      this.pastGround = true;
      this.onPastGround();
      return;
    }
    const aspect = (this.container.clientWidth || 1) / (this.container.clientHeight || 1);
    const footprint = viewFootprint([target.x, -target.z], radius, FOV, aspect);
    if (withinGround(footprint, this.groundBox, LEAVE_MARGIN)) return;
    this.pastGround = true;
    this.onPastGround();
  }

  draw() {
    this.showTapped();
    this.aimMoveHandles();
    this.placeDepthLabels();
    if (isPhone()) this.keepLabelsOnScreen();
    this.scaleTower();
    this.scaleDots();
    this.placeTowerIcon();
    // A scale holds only looking straight down; tilted, the ground's scale changes across the view, so none is given.
    const groundScale = this.currentView().polar < FLAT ? this.metresPerPixel() : null;
    if (groundScale == null ? this.groundScale != null : this.groundScale == null || Math.abs(groundScale / this.groundScale - 1) > 0.002) {
      this.groundScale = groundScale;
      this.onGroundScale?.(groundScale);
    }
    if (this.cut && this.plane.distanceToPoint(this.camera.position) > 0) this.plane.negate();
    this.renderer.clear();
    this.renderer.render(this.context, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  }

  // Picks under the pointer once it has moved, at most every PICK_MS and not while the view moves by hand.
  pickHover(now) {
    if (!this.pointer?.moved || this.flight || this.dragging || now - this.pickedAt < PICK_MS) return;
    this.pointer.moved = false;
    this.pickedAt = now;
    const hit = this.pick(this.pointer.ndc);
    this.onHover?.(hit && { ...hit, clientX: this.pointer.x, clientY: this.pointer.y });
  }

  pick(ndc, slop = HOVER_PIXELS, towerSlop = TOWER_HOVER_PIXELS) {
    const near = this.pickNear(ndc, slop, towerSlop);
    if (near) return near;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);
    const targets = [
      ...this.dots,
      ...(this.tower ? [this.tower] : []),
      ...(this.layersShown ? (this.probeParts ?? []).flatMap(p => p.beads) : []),
      this.surface,
      ...this.slices.filter(s => s.group.visible).map(s => s.mesh),
    ].filter(o => o.visible);
    for (const hit of raycaster.intersectObjects(targets, false)) {
      const { kind } = hit.object.userData;
      const cutAway = this.cutActive;
      if (cutAway && this.plane.distanceToPoint(hit.point) < 0) continue;
      const e = hit.point.x;
      const n = -hit.point.z;
      if ((hit.object.material.userData.peel ?? 1) < 0.5) continue;
      if (kind === 'ground' || kind === 'slice') {
        if (!insideRing([e, n], this.ring)) continue;
        // While the scene stands in for the 2D map, the ground reads as the map does: the field it
        // shows, or nothing.
        const world = hit.point;
        if (kind === 'ground' && !this.layersShown) return this.groundValue ? { kind: 'field', value: this.groundValue(e, n), world } : null;
        if (kind === 'ground') return { kind, elevation: this.terrain.base + this.terrain.heightAt(e, n), world };
        const { depth, key, label, index } = hit.object.userData;
        return { kind, depth, key, label, value: this.fields[index]?.(e, n), world };
      }
      return { ...hit.object.userData, world: hit.point };
    }
    return null;
  }

  bindPointer() {
    const element = this.renderer.domElement;
    const unbindTouch = this.bindTouch();
    const move = event => {
      // A finger has no hover: a tap reads instead (`bindTouch`).
      if (event.pointerType === 'touch') return;
      const box = element.getBoundingClientRect();
      this.pointer = {
        x: event.clientX - box.left,
        y: event.clientY - box.top,
        ndc: new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1),
        moved: true,
      };
      this.wake();
    };
    const leave = event => {
      if (event.pointerType === 'touch') return;
      this.pointer = null;
      this.onHover?.(null);
    };
    let down = null;
    // A drag that pans moves the ground with the pointer, as the 2D map does: damping, which
    // eases rotating and zooming, would make it trail behind.
    const press = event => {
      down = [event.clientX, event.clientY];
      if (event.button === 0) this.controls.enableDamping = false;
    };
    const release = event => {
      this.controls.enableDamping = true;
      if (event.pointerType === 'touch') return;
      if (!down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 4 || this.flight) return;
      move(event);
      const hit = this.pick(this.pointer.ndc);
      if (hit?.kind === 'slice' || hit?.kind === 'probe') this.onPick?.(hit.depth);
    };
    // Shift with the arrows tilts and turns, plus and minus zoom, as on other 3D maps.
    const keys = event => {
      const step = {
        ArrowUp: { tilt: -KEY_TURN },
        ArrowDown: { tilt: KEY_TURN },
        ArrowLeft: { turn: KEY_TURN },
        ArrowRight: { turn: -KEY_TURN },
      }[event.key];
      if (step && event.shiftKey) this.nudge(step);
      else if (event.key === '+' || event.key === '=') this.nudge({ zoom: 1 / ZOOM_STEP });
      else if (event.key === '-') this.nudge({ zoom: ZOOM_STEP });
      else return;
      event.preventDefault();
    };
    const menu = event => event.preventDefault();
    element.tabIndex = 0;
    element.addEventListener('keydown', keys);
    element.addEventListener('contextmenu', menu);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerleave', leave);
    element.addEventListener('pointerdown', press);
    element.addEventListener('pointerup', release);
    const cancel = () => {
      this.controls.enableDamping = true;
    };
    element.addEventListener('pointercancel', cancel);
    this.unbindPointer = () => {
      element.removeEventListener('keydown', keys);
      element.removeEventListener('contextmenu', menu);
      element.removeEventListener('pointercancel', cancel);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerleave', leave);
      element.removeEventListener('pointerdown', press);
      element.removeEventListener('pointerup', release);
      unbindTouch();
    };
  }

  // Touch on the scene: one finger moves the ground (the controls'), two pinch, twist and move, or
  // tilt (`touchStep`), and a tap reads what it lands on (`tapAt`). A press anywhere else drops the reading.
  bindTouch() {
    const element = this.renderer.domElement;
    const fingers = new Map();
    let gesture = null;
    let tap = null;
    const local = event => {
      const box = element.getBoundingClientRect();
      return [event.clientX - box.left, event.clientY - box.top];
    };
    const down = event => {
      if (event.pointerType !== 'touch') return;
      fingers.set(event.pointerId, local(event));
      const [x, y] = local(event);
      tap = fingers.size === 1 ? { id: event.pointerId, x, y, time: event.timeStamp } : null;
      gesture = fingers.size === 2 ? startGesture([...fingers.values()]) : null;
    };
    const move = event => {
      if (!fingers.has(event.pointerId)) return;
      fingers.set(event.pointerId, local(event));
      if (!gesture) return;
      const step = stepGesture(gesture, [...fingers.values()]);
      gesture = step.state;
      this.touchStep(step);
    };
    const up = event => {
      if (!fingers.delete(event.pointerId)) return;
      gesture = null;
      if (event.type !== 'pointerup' || tap?.id !== event.pointerId || fingers.size) return;
      const [x, y] = local(event);
      if (isTap(tap, { x, y, time: event.timeStamp })) this.tapAt(x, y);
      tap = null;
    };
    const elsewhere = event => {
      if (event.pointerType === 'touch' && event.target !== element) this.setTapped(null);
    };
    const document = element.ownerDocument;
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    document.addEventListener('pointerdown', elsewhere, true);
    return () => {
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
      document.removeEventListener('pointerdown', elsewhere, true);
    };
  }

  // The ground's point under a screen point, [x, y] in px, on the level plane at `level` metres up.
  groundUnder([x, y], level) {
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    this.camera.updateMatrixWorld();
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), this.camera);
    return raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -level), new THREE.Vector3());
  }

  /**
   * One step of a two-finger gesture (`stepGesture`): a tilt tilts the view, up tilting further
   * over, within the tilt the distance allows; a pinch zooms and turns the view and keeps the
   * ground that was under the fingers' centre under it, so the ground follows the fingers.
   */
  touchStep({ from, to, scale, twist, tilt }) {
    if (!this.steering || this.flight || !this.controls.enabled) return;
    const view = this.currentView();
    if (tilt) {
      const polar = view.polar - (tilt * TOUCH_TILT) / (this.container.clientHeight || 1);
      this.applyView({ ...view, polar: Math.min(this.tiltLimit(view.radius), Math.max(FLAT_POLAR, polar)) });
    } else {
      if (scale === 1 && !twist && from[0] === to[0] && from[1] === to[1]) return;
      const level = view.target.y;
      const held = this.groundUnder(from, level);
      const radius = Math.min(this.maxDistance, Math.max(MIN_DISTANCE, view.radius / scale));
      this.applyView({ ...view, radius, azimuth: view.azimuth + twist });
      const now = this.groundUnder(to, level);
      if (held && now) {
        const shift = held.sub(now);
        this.applyView({ ...this.currentView(), target: view.target.clone().add(shift) });
      }
    }
    this.controls.update();
    this.invalidate();
  }

  // Reads what a tap at [x, y] px lands on, with a fingertip's margin, and keeps it on screen; a
  // tap on nothing drops the last reading. A tap on a slice or a probe chooses its depth, as a click does.
  tapAt(x, y) {
    if (!this.steering || this.flight) return;
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    const hit = this.pick(new THREE.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), TAP_PIXELS, TOWER_TAP_PIXELS);
    if (hit?.kind === 'slice' || hit?.kind === 'probe') this.onPick?.(hit.depth);
    this.setTapped(hit);
  }

  // The screen point, [x, y] px, of a point in the scene, or null behind the camera or off the view.
  screenOf(world) {
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    const v = world.clone().project(this.camera);
    if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
    return [((v.x + 1) * width) / 2, ((1 - v.y) * height) / 2];
  }

  /** Keeps a tap's reading on screen, following the point it read, or drops it with null. */
  setTapped(hit) {
    if (!hit?.world) {
      if (this.tapped) this.onHover?.(null);
      this.tapped = null;
      return;
    }
    const at = this.screenOf(hit.world);
    // A marker's label keeps its place above the marker as the view moves.
    const offset = hit.anchor && at ? [hit.anchor[0] - at[0], hit.anchor[1] - at[1]] : [0, 0];
    this.tapped = { hit, world: hit.world, offset, shown: null };
    this.showTapped();
  }

  // Re-reads the tapped point after what the scene shows there changed, as the hover would.
  refreshTapped() {
    if (!this.tapped) return;
    this.tapped.stale = true;
    this.invalidate();
  }

  // Places the tap's reading where its point now is on screen, and hides it while the point is off the view.
  showTapped() {
    const tapped = this.tapped;
    if (!tapped) return;
    this.camera.updateMatrixWorld();
    let at = this.screenOf(tapped.world);
    if (tapped.stale && at) {
      tapped.stale = false;
      const width = this.container.clientWidth || 1;
      const height = this.container.clientHeight || 1;
      const ndc = new THREE.Vector2((at[0] / width) * 2 - 1, 1 - (at[1] / height) * 2);
      const hit = this.pick(ndc, TAP_PIXELS, TOWER_TAP_PIXELS);
      if (!hit?.world) {
        this.setTapped(null);
        return;
      }
      tapped.hit = hit;
      tapped.world = hit.world;
      at = this.screenOf(hit.world);
      tapped.offset = hit.anchor && at ? [hit.anchor[0] - at[0], hit.anchor[1] - at[1]] : [0, 0];
      tapped.shown = null;
    }
    const last = tapped.shown;
    if (!at) {
      if (last !== 'off') this.onHover?.(null);
      tapped.shown = 'off';
      return;
    }
    if (last && last !== 'off' && Math.abs(last[0] - at[0]) < 0.5 && Math.abs(last[1] - at[1]) < 0.5) return;
    tapped.shown = at;
    const { hit, offset } = tapped;
    this.onHover?.({
      ...hit,
      clientX: at[0],
      clientY: at[1],
      ...(hit.anchor ? { anchor: [at[0] + offset[0], at[1] + offset[1]] } : {}),
    });
  }

  resize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.labels.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.maxDistance = this.distanceLimit();
    this.controls.maxDistance = this.maxDistance;
    this.phoneFlat = null;
    this.outline?.material.resolution.set(width, height);
    this.scheduleDetail();
    this.invalidate();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    clearTimeout(this.detailTimer);
    this.detailTexture?.dispose();
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.unbindPointer();
    this.controls.dispose();
    for (const root of [this.scene, this.context]) {
      root.traverse(o => {
        o.geometry?.dispose();
        if (o.material) {
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
    }
    this.holeMask.dispose();
    this.insideMask.dispose();
    this.outsideMask.dispose();
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labels.domElement.remove();
  }
}

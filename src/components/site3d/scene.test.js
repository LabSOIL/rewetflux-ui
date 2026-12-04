import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A renderer that records what it is asked to do; the loop it is given is driven by the tests.
const renderers = [];
vi.mock('three', async importOriginal => {
  const actual = await importOriginal();
  class StubRenderer {
    constructor() {
      this.domElement = document.createElement('canvas');
      this.capabilities = { getMaxAnisotropy: () => 1 };
      this.loop = null;
      this.rendered = 0;
      renderers.push(this);
    }
    setAnimationLoop(callback) {
      this.loop = callback;
    }
    render() {
      this.rendered += 1;
    }
    setPixelRatio() {}
    setSize() {}
    setClearColor() {}
    clear() {}
    clearDepth() {}
    compile() {}
    initTexture() {}
    dispose() {}
  }
  return { ...actual, WebGLRenderer: StubRenderer };
});

const { SiteScene } = await import('./scene');
const { terrainModel } = await import('./terrain');

const flatTerrain = bounds => terrainModel({ bounds, size: [3, 3], base: 0, heights: new Array(9).fill(0) });
const grid = { width: 2, height: 2 };
const coverage = new Uint8Array(4).fill(255);

let clock;
let scene;
let renderer;

beforeEach(() => {
  clock = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientWidth', { value: 400 });
  Object.defineProperty(container, 'clientHeight', { value: 300 });
  document.body.append(container);
  scene = new SiteScene(container, {
    terrain: flatTerrain([8.0, 47.0, 8.004, 47.003]),
    ring: [[-50, -50], [50, -50], [50, 50], [-50, 50]],
    grid,
    coverage,
    positions: [{ name: 'a', x: 0, y: 0 }],
    surroundings: { terrain: flatTerrain([7.99, 46.99, 8.014, 47.013]), grid, coverage },
    spacing: 2,
    flat: 1,
  });
  renderer = renderers.at(-1);
});

afterEach(() => {
  scene.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// Runs the loop's callback as the browser would, one frame each 16 ms, while a loop is set.
function tick(frames) {
  for (let i = 0; i < frames; i += 1) {
    if (!renderer.loop) return;
    clock += 16;
    renderer.loop();
  }
}

// Passes drawn: the scene draws the context and the layers in two renders.
const drawn = () => renderer.rendered / 2;

describe('SiteScene frames', () => {
  it('draws the first frames and then stops with the loop released', () => {
    tick(200);
    expect(drawn()).toBeGreaterThan(0);
    expect(renderer.loop).toBeNull();
    const before = drawn();
    tick(50);
    expect(drawn()).toBe(before);
  });

  it('draws again for an invalidation, then stops', () => {
    tick(200);
    const before = drawn();
    scene.invalidate();
    expect(renderer.loop).not.toBeNull();
    tick(200);
    expect(drawn()).toBe(before + 1);
    expect(renderer.loop).toBeNull();
  });

  it('draws every frame of a flight and none once it ends and the peel has settled', () => {
    tick(200);
    scene.setSteering(true);
    scene.setSelectedDepth(20);
    scene.flyTo(scene.obliqueView(), null, 160);
    tick(200);
    const settled = drawn();
    expect(renderer.loop).toBeNull();
    expect(scene.flight).toBeNull();
    tick(50);
    expect(drawn()).toBe(settled);
    scene.setSelectedDepth(null);
    tick(200);
    expect(drawn()).toBeGreaterThan(settled);
    expect(renderer.loop).toBeNull();
  });

  it('wakes for a resize and a basemap change', () => {
    tick(200);
    const before = drawn();
    scene.resize();
    tick(200);
    expect(drawn()).toBe(before + 1);
    scene.setSelectedDepth(20);
    tick(200);
    expect(drawn()).toBeGreaterThan(before + 1);
  });

  it('does not draw after it is disposed', () => {
    tick(200);
    scene.dispose();
    scene.invalidate();
    expect(renderer.loop).toBeNull();
  });
});

describe('SiteScene layers', () => {
  const settle = () => tick(200);
  const polar = () => scene.currentView().polar;
  const FLAT_POLAR = 0.0001;

  it('stays flat while zooming in from the flat distance with layers off', () => {
    settle();
    scene.setSteering(true);
    scene.setLayers(false);
    settle();
    expect(polar()).toBeCloseTo(FLAT_POLAR, 5);
    for (const radius of [scene.flat, scene.flat * 0.6, scene.flat * 0.2, 1]) {
      scene.show({ ...scene.currentView(), radius, polar: FLAT_POLAR });
      settle();
      expect(polar()).toBeCloseTo(FLAT_POLAR, 5);
    }
  });

  it('does not let a rotate drag or a tilt step raise the tilt with layers off', () => {
    settle();
    scene.setSteering(true);
    scene.setLayers(false);
    settle();
    scene.nudge({ tilt: 0.5 });
    expect(polar()).toBeCloseTo(FLAT_POLAR, 5);
    scene.show({ ...scene.currentView(), polar: 0.9 });
    settle();
    expect(scene.controls.maxPolarAngle).toBeLessThan(0.01);
    expect(polar()).toBeLessThan(0.01);
  });

  it('tilts with the zoom again once layers are on', () => {
    settle();
    scene.setSteering(true);
    scene.setLayers(false);
    settle();
    scene.flat = 1e5;
    scene.setLayers(true);
    settle();
    expect(polar()).toBeGreaterThan(0.1);
    expect(scene.tiltFor(scene.flat * 0.2)).toBeGreaterThan(0.1);
    expect(scene.controls.maxPolarAngle).toBeGreaterThan(0.5);
  });
});

describe('SiteScene variables', () => {
  it('colours the position dots by name, hides one with no value and draws a name left out white', () => {
    scene.setPositionColours({ a: '#ff0000' });
    expect(scene.dots[0].material.color.getHexString()).toBe('ff0000');
    expect(scene.dots[0].visible).toBe(true);
    scene.setPositionColours({ a: null });
    expect(scene.dots[0].visible).toBe(false);
    scene.setPositionColours({});
    expect(scene.dots[0].visible).toBe(true);
    expect(scene.dots[0].material.color.getHexString()).toBe('ffffff');
  });

  it('hides the slices, their labels and the probes while the layers are off', () => {
    scene.setLayersShown(false);
    expect(scene.slices.every(s => !s.group.visible)).toBe(true);
    expect(scene.probes.visible).toBe(false);
    scene.setLayersShown(true);
    expect(scene.slices[0].group.visible).toBe(true);
    expect(scene.probes.visible).toBe(true);
  });
});

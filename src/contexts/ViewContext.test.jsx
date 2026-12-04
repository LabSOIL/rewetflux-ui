import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewProvider, opensIn3D, useView } from './ViewContext';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// A browser that draws WebGL2: the canvas hands out a context for 'webgl2' and none otherwise.
const drawsWebGL2 = (available = true) => {
  vi.stubGlobal('WebGLRenderingContext', function WebGLRenderingContext() {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(kind =>
    available && kind === 'webgl2' ? {} : null,
  );
};

const linkTo = search => window.history.replaceState(null, '', `/${search}`);

describe('opensIn3D', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    linkTo('');
  });

  it('opens in 3D by default where WebGL2 draws', () => {
    drawsWebGL2();
    linkTo('');
    expect(opensIn3D()).toBe(true);
  });

  it('opens on the 2D map when the link asks for it with ?view=2d', () => {
    drawsWebGL2();
    linkTo('?view=2d');
    expect(opensIn3D()).toBe(false);
  });

  it('opens on the 2D map where WebGL2 does not draw', () => {
    drawsWebGL2(false);
    linkTo('');
    expect(opensIn3D()).toBe(false);
  });
});

describe('ViewProvider started in 3D', () => {
  let container;
  let root;
  let view;

  const Probe = () => {
    view = useView();
    return null;
  };

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <ViewProvider start3D={() => true}>
          <Probe />
        </ViewProvider>,
      );
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  // The map stays visible under the scene until the scene is shown over it.
  it('is in 3D with the map still shown', () => {
    expect(view.mode).toBe('3d');
    expect(view.shown).toBe(false);
  });
});

describe('ViewProvider where the browser draws no WebGL2', () => {
  let container;
  let root;
  let view;

  const Probe = () => {
    view = useView();
    return null;
  };

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <ViewProvider start3D={() => false} draws3D={() => false}>
          <Probe />
        </ViewProvider>,
      );
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('keeps the map when the 3D layers are asked for, says why, and leaves the layers off', async () => {
    await act(async () => view.toggleLayers());
    expect(view.mode).toBe('2d');
    expect(view.layers).toBe(false);
    expect(view.no3D).toBe(true);
    await act(async () => view.dismissNo3D());
    expect(view.no3D).toBe(false);
  });

  it('keeps the map when the scene is opened another way', async () => {
    await act(async () => view.open3D(null));
    expect(view.mode).toBe('2d');
  });

  it('hands back to the map when the scene fails as it opens', async () => {
    await act(async () => view.failed3D());
    expect(view.mode).toBe('2d');
    expect(view.no3D).toBe(true);
  });
});

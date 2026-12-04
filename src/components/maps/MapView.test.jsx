import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import MapView from './MapView';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SITE = {
  extent: [[46.93, 8.03], [46.995, 8.09]],
  centroid: [46.964, 8.06],
};

describe('MapView', () => {
  let container;
  let root;
  let recentred;

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    recentred = [];
    await act(async () => {
      root.render(
        <MapView
          areas={[]}
          activeAreaId={null}
          selectedData="Redox"
          selectArea={() => {}}
          setShouldRecenter={value => recentred.push(value)}
          shouldRecenter={false}
          extent={SITE.extent}
          centroid={SITE.centroid}
          defaultColour="#000000"
          depth={5}
          redoxMin={0}
          redoxMax={1}
        />,
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('draws a scale bar on the map', () => {
    expect(container.querySelector('.leaflet-control-scale')).not.toBeNull();
  });

  it('draws no zoom box on a Shift-drag', () => {
    const map = container.querySelector('.leaflet-container');
    const mouse = (type, x) =>
      new MouseEvent(type, { bubbles: true, shiftKey: true, button: 0, which: 1, clientX: x, clientY: x });
    map.dispatchEvent(mouse('mousedown', 10));
    document.dispatchEvent(mouse('mousemove', 60));
    expect(container.querySelector('.leaflet-zoom-box')).toBeNull();
    document.dispatchEvent(mouse('mouseup', 60));
  });

  const controls = () => container.querySelector('.map-view > .view-controls');
  const control = name => controls().querySelector(`button[aria-label="${name}"]`);

  it('keeps the view controls outside the map, a recentre button above Zoom in and Zoom out', () => {
    expect(controls().closest('.leaflet-container')).toBeNull();
    const names = [...controls().querySelectorAll('button')].map(b => b.getAttribute('aria-label'));
    expect(names).toEqual(['Recentre on the site', 'Zoom in', 'Zoom out']);
    expect(container.querySelector('.leaflet-control-zoom')).toBeNull();
  });

  it('shows no compass on the 2D map, which is always north up, and recentres on the site', async () => {
    expect(controls().querySelector('.view-controls-north')).toBeNull();
    await act(async () => control('Recentre on the site').click());
    expect(recentred).toEqual([true]);
  });

  const switcher = () => container.querySelector('.map-view > .map-basemap');
  const current = () => switcher().querySelector('.map-basemap-current');
  const options = () => [...switcher().querySelectorAll('.map-basemap-option')];
  const names = () => options().map(b => b.textContent.trim());
  const thumbnail = el => el.querySelector('.map-basemap-thumbnail').style.backgroundImage;
  const pointer = (el, type, init = {}) =>
    act(() => {
      el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'mouse', ...init }));
    });

  it('shows the basemap in use at the corner of the map, the other two folded behind it', () => {
    expect(switcher().closest('.leaflet-container')).toBeNull();
    expect(current().textContent.trim()).toBe('Terrain');
    expect(names()).toEqual(['Topo', 'Aerial']);
    expect(switcher().classList.contains('open')).toBe(false);
    expect(options().every(b => b.tabIndex === -1)).toBe(true);
  });

  it('folds the other two out as soon as the mouse is on it, and switches to the one chosen', async () => {
    await pointer(current(), 'pointerover');
    expect(switcher().classList.contains('open')).toBe(true);
    expect(options().every(b => b.tabIndex === 0)).toBe(true);
    expect(thumbnail(options()[1])).toContain('ch.swisstopo.swissimage');
    await act(async () => options()[1].click());
    expect(current().textContent.trim()).toBe('Aerial');
    expect(names()).toEqual(['Terrain', 'Topo']);
    expect(switcher().classList.contains('open')).toBe(false);
    expect(container.querySelector('.leaflet-tile-pane .leaflet-layer')).not.toBeNull();
  });

  it('folds out on a tap or a key as well, for a pointer that cannot hover', async () => {
    await act(async () => current().click());
    expect(switcher().classList.contains('open')).toBe(true);
    await act(async () => options()[0].click());
    expect(current().textContent.trim()).toBe('Topo');
  });

  it('carries no logos', () => {
    expect(container.querySelector('.map-view img[alt$="Logo"]')).toBeNull();
  });

  it('holds the legend alone in the card at the top right', () => {
    const card = container.querySelector('.map-card');
    expect(container.querySelectorAll('.map-card')).toHaveLength(1);
    expect(card.querySelector('.legend-title').textContent).toBe('Redox [mV]');
    expect(card.querySelector('input, hr')).toBeNull();
  });
});

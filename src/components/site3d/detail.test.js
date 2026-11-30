import { describe, expect, it } from 'vitest';
import { metresPerPixel } from '../../contexts/ViewContext';
import { detailView, needsDetail } from './detail';

const LAT = 47.2;
const FOV = 30;
const GROUND = [-1300, -1300, 1300, 1300];
const SCREEN = { width: 1200, height: 800 };

// The camera distance at which one screen pixel spans the ground one pixel spans at `zoom`.
const distanceAt = zoom =>
  (metresPerPixel(zoom, LAT) * SCREEN.height) / 2 / Math.tan((FOV / 2) * (Math.PI / 180));

const view = (overrides = {}) => ({
  target: [0, 0],
  distance: distanceAt(17),
  polar: 0,
  fov: FOV,
  screen: SCREEN,
  lat: LAT,
  ground: GROUND,
  maxZoom: 20,
  baseZoom: 16,
  maxPixels: 3072,
  ...overrides,
});

const width = ([w, , e]) => e - w;
const height = ([, s, , n]) => n - s;

describe('detailView', () => {
  it('chooses the map zoom of a flat view at the opening distance and covers what is on screen', () => {
    const { zoom, bounds } = detailView(view());
    expect(zoom).toBe(17);
    const ground = metresPerPixel(17, LAT);
    expect(width(bounds)).toBeGreaterThanOrEqual(SCREEN.width * ground);
    expect(height(bounds)).toBeGreaterThanOrEqual(SCREEN.height * ground);
  });

  it('chooses a finer zoom for a closer view', () => {
    expect(detailView(view({ distance: distanceAt(19) })).zoom).toBe(19);
  });

  it('keeps the zoom whose pixel is at or under the screen pixel between two zooms', () => {
    expect(detailView(view({ distance: distanceAt(17.4) })).zoom).toBe(18);
  });

  it('stops at the layer deepest native zoom', () => {
    expect(detailView(view({ distance: distanceAt(22), maxZoom: 20 })).zoom).toBe(20);
  });

  it('keeps the box within a number of pixels, shrinking it round the target', () => {
    const { zoom, bounds } = detailView(view({ distance: distanceAt(18), maxPixels: 1000 }));
    expect(zoom).toBe(18);
    expect(width(bounds)).toBeCloseTo(1000 * metresPerPixel(18, LAT), 3);
    expect(height(bounds)).toBeCloseTo(1000 * metresPerPixel(18, LAT), 3);
  });

  it('reaches further along the ground for a tilted view', () => {
    const flat = detailView(view()).bounds;
    const tilted = detailView(view({ polar: 1 })).bounds;
    expect(width(tilted)).toBeGreaterThan(width(flat));
  });

  it('clamps the box to the ground when the view reaches past its edge', () => {
    const { bounds } = detailView(view({ target: [1200, -1250] }));
    expect(bounds[2]).toBe(1300);
    expect(bounds[1]).toBe(-1300);
    expect(bounds[0]).toBeGreaterThan(-1300);
    expect(bounds[3]).toBeLessThan(1300);
  });

  it('gives nothing when the view is wholly outside the ground', () => {
    expect(detailView(view({ target: [5000, 0] }))).toBeNull();
  });

  it('gives nothing when the base is as fine as the view needs', () => {
    expect(detailView(view({ distance: distanceAt(16) }))).toBeNull();
    expect(detailView(view({ distance: distanceAt(14) }))).toBeNull();
  });
});

describe('needsDetail', () => {
  const current = { zoom: 17, bounds: [-500, -400, 500, 400] };

  it('wants the first detail', () => {
    expect(needsDetail(null, current)).toBe(true);
  });

  it('wants nothing when there is none to show and none shown', () => {
    expect(needsDetail(null, null)).toBe(false);
  });

  it('keeps the detail shown while the view stays within it at the same zoom', () => {
    expect(needsDetail(current, { zoom: 17, bounds: [-300, -300, 300, 300] })).toBe(false);
  });

  it('redraws when the view moves past the box or changes zoom', () => {
    expect(needsDetail(current, { zoom: 17, bounds: [-300, -300, 700, 300] })).toBe(true);
    expect(needsDetail(current, { zoom: 18, bounds: [-300, -300, 300, 300] })).toBe(true);
  });

  it('drops the detail when the view no longer needs one', () => {
    expect(needsDetail(current, null)).toBe(true);
  });
});

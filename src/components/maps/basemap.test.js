import { describe, expect, it } from 'vitest';
import { BASEMAP_LAYERS, DEFAULT_BASEMAP_ID, MAX_ZOOM, SITE_ELEVATION, baseLayers, thumbnailTiles, tileOptions, washesSite } from './basemap';

describe('basemap layers', () => {
  it('lists the terrain, topo and aerial swisstopo base layers', () => {
    expect(BASEMAP_LAYERS.map(layer => layer.id)).toEqual(['terrain', 'topo', 'aerial']);
    for (const layer of BASEMAP_LAYERS) {
      expect(layer.url.startsWith('https://wmts20.geo.admin.ch/')).toBe(true);
    }
  });

  it('shows the terrain by default', () => {
    expect(DEFAULT_BASEMAP_ID).toBe('terrain');
  });

  it("lays the site's elevation over the terrain's relief only, on the bounds its image covers", () => {
    const withSite = BASEMAP_LAYERS.filter(layer => layer.site);
    expect(withSite.map(layer => layer.id)).toEqual(['terrain']);
    expect(withSite[0].site).toBe(SITE_ELEVATION);
    const [[south, west], [north, east]] = SITE_ELEVATION.bounds;
    expect(south).toBeLessThan(north);
    expect(west).toBeLessThan(east);
    expect(SITE_ELEVATION.min).toBeLessThan(SITE_ELEVATION.max);
  });
});

describe('base layers drawn', () => {
  it("draws the site's elevation only while no variable is shown, so its colours never read as a variable's", () => {
    expect(baseLayers('terrain', false)[0].site).toBe(SITE_ELEVATION);
    expect(baseLayers('terrain', true)[0].site).toBeNull();
    expect(baseLayers('terrain', true)[0].url).toBe(baseLayers('terrain', false)[0].url);
    expect(baseLayers('aerial', false).map(layer => layer.id)).toEqual(['aerial']);
  });

  it('tints the site over the topo and aerial bases, and not over the terrain, whose relief draws its ground', () => {
    expect(BASEMAP_LAYERS.map(layer => [layer.id, washesSite(layer.id)])).toEqual([
      ['terrain', false],
      ['topo', true],
      ['aerial', true],
    ]);
  });
});

describe('basemap zoom', () => {
  it('gives each layer the deepest zoom its swisstopo tiles reach', () => {
    const nativeZoom = Object.fromEntries(BASEMAP_LAYERS.map(layer => [layer.id, layer.maxNativeZoom]));
    expect(nativeZoom).toEqual({ terrain: 18, topo: 19, aerial: 20 });
  });

  it('lets the map zoom to the deepest native zoom of any layer', () => {
    expect(MAX_ZOOM).toBe(20);
    for (const layer of BASEMAP_LAYERS) {
      expect(MAX_ZOOM).toBeGreaterThanOrEqual(layer.maxNativeZoom);
    }
  });

  it('gives each tile layer the map maximum, so tiles scale up past their native zoom', () => {
    for (const layer of BASEMAP_LAYERS) {
      const options = tileOptions(layer);
      expect(options.url).toBe(layer.url);
      expect(options.maxNativeZoom).toBe(layer.maxNativeZoom);
      expect(options.maxZoom).toBe(MAX_ZOOM);
    }
  });
});

describe('basemap thumbnails', () => {
  const layer = { url: 'https://tiles.test/{z}/{x}/{y}.png' };

  it('takes the tiles around a point, placed from the thumbnail centre', () => {
    // The Web Mercator origin is the corner the four tiles of zoom 1 share.
    const tiles = thumbnailTiles(layer, [0, 0], { zoom: 1, scale: 0.5, width: 100, height: 60 });
    expect(tiles).toEqual([
      { url: 'https://tiles.test/1/0/0.png', dx: -128, dy: -128, size: 128 },
      { url: 'https://tiles.test/1/1/0.png', dx: 0, dy: -128, size: 128 },
      { url: 'https://tiles.test/1/0/1.png', dx: -128, dy: 0, size: 128 },
      { url: 'https://tiles.test/1/1/1.png', dx: 0, dy: 0, size: 128 },
    ]);
  });

  it('needs one tile for a thumbnail inside it', () => {
    // A quarter of the way into the north-east tile of zoom 1, both ways.
    const quarter = (2 * Math.PI * 6378137) / 8;
    const tiles = thumbnailTiles(layer, [quarter, quarter], { zoom: 1, scale: 1, width: 40, height: 40 });
    expect(tiles).toEqual([{ url: 'https://tiles.test/1/1/0.png', dx: -64, dy: -192, size: 256 }]);
  });
});

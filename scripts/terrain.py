"""Write the swissALTI3D height grids the 3D view draws, into src/data/:

- terrain.json, the block around the site polygon, from the 0.5 m model;
- surroundings.json, a square about 2.6 km across centred on the polygon, from the 2 m model;
- elevation.webp and elevation.json, the site's elevation inside the polygon at the 0.5 m model's
  own resolution, coloured low to high on the project's topography palette over its own range and
  blended with a hillshade as the project's maps draw it, for the Terrain basemap.

Each grid is regular in Web Mercator (EPSG:3857), so it lines up with the swisstopo basemap
tiles. Running it twice gives the same files. Needs the GDAL command-line tools, and GDAL's
Python bindings with NumPy for the elevation image.

    python3 scripts/terrain.py [--cache DIR]
"""

import argparse
import json
import math
import subprocess
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "src" / "data"
SITE = DATA / "site.json"
STAC_ITEMS = "https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items"
EARTH_RADIUS = 6378137.0
SITE_PAD = 0.2
SITE_CELLS = 128
SURROUNDINGS_HALF_SPAN = 1300.0
SURROUNDINGS_CELLS = 208
# The elevation image: the 0.5 m model's own ground resolution, the project maps' palette from low
# to high, and their hillshade, lit from 315 degrees at 45 degrees, laid over it at a fifth.
ELEVATION_METRES = 0.5
TOPO_PALETTE = [
    (0.97, 0.95, 0.89), (0.87, 0.89, 0.79), (0.65, 0.80, 0.64), (0.35, 0.68, 0.52),
    (0.13, 0.56, 0.53), (0.08, 0.39, 0.45), (0.07, 0.22, 0.38), (0.06, 0.11, 0.29),
]
HILLSHADE_ALPHA = 0.20


def mercator(lon, lat):
    return (
        EARTH_RADIUS * math.radians(lon),
        EARTH_RADIUS * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)),
    )


def lon_lat(x, y):
    return (
        math.degrees(x / EARTH_RADIUS),
        math.degrees(2 * math.atan(math.exp(y / EARTH_RADIUS)) - math.pi / 2),
    )


def polygon_box(polygon):
    points = [p for ring in polygon["coordinates"] for p in ring]
    xs, ys = zip(*(mercator(lon, lat) for lon, lat in points))
    return min(xs), min(ys), max(xs), max(ys)


def site_bounds(polygon):
    x0, y0, x1, y1 = polygon_box(polygon)
    width, height = x1 - x0, y1 - y0
    return x0 - SITE_PAD * width, y0 - SITE_PAD * height, x1 + SITE_PAD * width, y1 + SITE_PAD * height


def surroundings_bounds(polygon):
    x0, y0, x1, y1 = polygon_box(polygon)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    # True metres to Web Mercator metres at the polygon's latitude.
    half = SURROUNDINGS_HALF_SPAN / math.cos(math.radians(lon_lat(cx, cy)[1]))
    return cx - half, cy - half, cx + half, cy + half


def tile_urls(bounds, gsd):
    west, south = lon_lat(bounds[0], bounds[1])
    east, north = lon_lat(bounds[2], bounds[3])
    url = f"{STAC_ITEMS}?bbox={west},{south},{east},{north}&limit=100"
    with urllib.request.urlopen(url, timeout=60) as response:
        features = json.load(response)["features"]
    latest = {}
    for feature in features:
        year, tile = feature["id"].split("_")[1:3]
        if tile not in latest or year > latest[tile][0]:
            href = next(
                a["href"] for a in feature["assets"].values() if a["href"].endswith(".tif") and a.get("eo:gsd") == gsd
            )
            latest[tile] = (year, href)
    return sorted(latest.values())


def fetch(urls, cache):
    paths = []
    for _, url in urls:
        path = cache / url.rsplit("/", 1)[1]
        if not path.exists():
            urllib.request.urlretrieve(url, path)
        paths.append(path)
    return paths


def warp(paths, bounds, cells, cache, name):
    width, height = bounds[2] - bounds[0], bounds[3] - bounds[1]
    step = max(width, height) / cells
    nx, ny = round(width / step), round(height / step)
    vrt, grid, text = cache / f"{name}.vrt", cache / f"{name}.tif", cache / f"{name}.asc"
    subprocess.run(["gdalbuildvrt", "-q", "-overwrite", str(vrt), *map(str, paths)], check=True)
    subprocess.run(
        ["gdalwarp", "-q", "-overwrite", "-t_srs", "EPSG:3857", "-te", *map(str, bounds),
         "-ts", str(nx), str(ny), "-r", "average", str(vrt), str(grid)],
        check=True,
    )
    subprocess.run(
        ["gdal_translate", "-q", "-of", "AAIGrid", "-co", "FORCE_CELLSIZE=TRUE", str(grid), str(text)], check=True
    )
    rows = [line.split() for line in text.read_text().splitlines()]
    values = [float(v) for row in rows if row and row[0][0] in "-0123456789" for v in row]
    return nx, ny, values


def write_grid(name, bounds, cells, gsd, cache):
    urls = tile_urls(bounds, gsd)
    nx, ny, values = warp(fetch(urls, cache), bounds, cells, cache, name)
    # The heights are cell centres, so the grid's corners sit half a cell inside the bounds.
    dx, dy = (bounds[2] - bounds[0]) / nx, (bounds[3] - bounds[1]) / ny
    west, south = lon_lat(bounds[0] + dx / 2, bounds[1] + dy / 2)
    east, north = lon_lat(bounds[2] - dx / 2, bounds[3] - dy / 2)
    base = math.floor(min(values))
    document = {
        "source": f"swisstopo swissALTI3D {', '.join(sorted({year for year, _ in urls}))}, {gsd:g} m, averaged",
        "bounds": [round(v, 7) for v in (west, south, east, north)],
        "size": [nx, ny],
        "base": base,
        "heights": [round((v - base) * 100) for v in values],
    }
    output = DATA / f"{name}.json"
    output.write_text(json.dumps(document, separators=(",", ":")) + "\n")
    print(f"{output.relative_to(ROOT)}: {nx} x {ny}, {min(values):.1f} to {max(values):.1f} m")


def write_elevation(polygon, cache):
    import numpy as np
    from osgeo import gdal, ogr, osr

    gdal.UseExceptions()
    x0, y0, x1, y1 = polygon_box(polygon)
    # Web Mercator metres per ground metre at the polygon's latitude.
    stretch = 1 / math.cos(math.radians(lon_lat((x0 + x1) / 2, (y0 + y1) / 2)[1]))
    step = ELEVATION_METRES * stretch
    nx, ny = math.ceil((x1 - x0) / step), math.ceil((y1 - y0) / step)
    x1, y0 = x0 + nx * step, y1 - ny * step
    urls = tile_urls((x0, y0, x1, y1), 0.5)
    vrt = cache / "elevation.vrt"
    subprocess.run(["gdalbuildvrt", "-q", "-overwrite", str(vrt), *map(str, fetch(urls, cache))], check=True)
    warped = gdal.Warp("", str(vrt), format="MEM", dstSRS="EPSG:3857", outputBounds=(x0, y0, x1, y1),
                       width=nx, height=ny, resampleAlg="bilinear", dstNodata=-9999)
    z = warped.GetRasterBand(1).ReadAsArray().astype(float)
    z[z == -9999] = np.nan

    # The polygon's cells, rows from the north.
    mask = gdal.GetDriverByName("MEM").Create("", nx, ny, 1, gdal.GDT_Byte)
    mask.SetGeoTransform(warped.GetGeoTransform())
    srs = osr.SpatialReference()
    srs.ImportFromEPSG(3857)
    mask.SetProjection(srs.ExportToWkt())
    source = ogr.GetDriverByName("MEM").CreateDataSource("")
    layer = source.CreateLayer("outline", srs)
    ring = ogr.Geometry(ogr.wkbLinearRing)
    for lon, lat in polygon["coordinates"][0]:
        ring.AddPoint_2D(*mercator(lon, lat))
    shape = ogr.Geometry(ogr.wkbPolygon)
    shape.AddGeometry(ring)
    feature = ogr.Feature(layer.GetLayerDefn())
    feature.SetGeometry(shape)
    layer.CreateFeature(feature)
    gdal.RasterizeLayer(mask, [1], layer, burn_values=[1])
    inside = (mask.GetRasterBand(1).ReadAsArray() == 1) & np.isfinite(z)

    # The palette over the heights inside the polygon, low to high.
    low, high = float(np.nanmin(z[inside])), float(np.nanmax(z[inside]))
    t = np.clip((np.nan_to_num(z, nan=low) - low) / max(high - low, 1e-9), 0, 1)
    stops = np.linspace(0, 1, len(TOPO_PALETTE))
    colour = np.stack([np.interp(t, stops, [c[k] for c in TOPO_PALETTE]) for k in range(3)], axis=-1)

    # The hillshade, on the ground's own metres, normalised over the image.
    filled = np.where(np.isfinite(z), z, low)
    d_north, d_east = np.gradient(filled, ELEVATION_METRES)
    d_north = -d_north  # rows run from the north
    slope = np.arctan(np.hypot(d_east, d_north))
    aspect = np.arctan2(d_north, -d_east)
    azimuth, altitude = math.radians(315), math.radians(45)
    shade = np.maximum(0, math.sin(altitude) * np.cos(slope) + math.cos(altitude) * np.sin(slope) * np.cos(azimuth - aspect))
    shade = (shade - shade.min()) / (shade.max() - shade.min() + 1e-12)
    grey = (0.15 + 0.85 * shade)[..., None]
    rgb = (1 - HILLSHADE_ALPHA) * colour + HILLSHADE_ALPHA * grey

    pixels = np.dstack([np.round(rgb * 255), np.where(inside, 255, 0)]).astype(np.uint8)
    image = gdal.GetDriverByName("MEM").Create("", nx, ny, 4, gdal.GDT_Byte)
    for k in range(4):
        image.GetRasterBand(k + 1).WriteArray(pixels[..., k])
    output = DATA / "elevation.webp"
    gdal.GetDriverByName("WEBP").CreateCopy(str(output), image, options=["LOSSLESS=TRUE"])
    for extra in DATA.glob("elevation.webp.aux.xml"):
        extra.unlink()
    west, south = lon_lat(x0, y0)
    east, north = lon_lat(x1, y1)
    years = ", ".join(sorted({year for year, _ in urls}))
    document = {
        "source": f"swisstopo swissALTI3D {years}, 0.5 m",
        "bounds": [round(v, 7) for v in (west, south, east, north)],
        "size": [nx, ny],
        "min": round(low, 1),
        "max": round(high, 1),
    }
    (DATA / "elevation.json").write_text(json.dumps(document) + "\n")
    print(f"src/data/elevation.webp: {nx} x {ny}, {low:.1f} to {high:.1f} m, {output.stat().st_size // 1024} kB")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, help="directory to keep the downloaded tiles in")
    args = parser.parse_args()
    polygon = json.loads(SITE.read_text())["outline"]
    with tempfile.TemporaryDirectory() as scratch:
        cache = args.cache or Path(scratch)
        cache.mkdir(parents=True, exist_ok=True)
        write_grid("terrain", site_bounds(polygon), SITE_CELLS, 0.5, cache)
        write_grid("surroundings", surroundings_bounds(polygon), SURROUNDINGS_CELLS, 2, cache)
        write_elevation(polygon, cache)


if __name__ == "__main__":
    main()

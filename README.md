# RewetFlux

## Overview
Related to the [Sensormap](https://github.com/LabSOIL/sensormap-ui) project, providing the outputs of the RewetFlux project.

## 3D view

The site opens in 3D where the browser draws WebGL2: straight down over the map's opening
framing, the ground from swissALTI3D draped with the chosen basemap and about 2.6 km of
surroundings. `?view=2d` opens the 2D map instead. The view tilts and turns by hand at any time,
to look at the ground around the site. The 3D layers button in the rail shows the chosen variable
as layers: one per depth the data holds it at (moisture and temperature at 15 and 60 cm, redox at
its four channels), the shallowest on the ground and each deeper one a step below, or for a gas
flux one layer on the ground for the chamber setting shown, as the chambers measure at the surface.
Each position keeps the map's marker, in its value's colour with a black border: on the ground with
the layers off, and with them on, on every layer it has a value at, joined by a thin rod. From a flat view it tilts to the
oblique view so they show, and turning them off leaves the view where it is. The controls
follow other 3D maps: scroll zooms, drag moves, right-drag or Shift-drag turns and tilts, Shift
with the arrows tilts and turns. The controls at the bottom right zoom; above them, Reset view
turns the view north up with the site in frame. The 2D map is always north up, and there the
same button recentres it on the site. With the layers on, zooming in tilts the view and drops the
deeper layers, until you tilt by hand. Picking a depth peels the layers above it away. With the layers on, a
cross-section cuts the landscape and the layers along a line, where the variable has layers below
the ground: its two move handles slide the cut nearer or further, and the turn handles at its ends
turn it (Shift snaps to 15°), and the Spacing slider under the 3D layers button sets how far apart
the layers hang. A gas flux, measured at the surface, shows its one layer without a cut. The basemap
switcher at the bottom left steps through the terrain, the topographic map and the aerial imagery,
in 2D and 3D alike. The site opens on the terrain: swisstopo's swissALTI3D shaded relief, darkened,
around the site, and inside its outline the site's own elevation from the 0.5 m model at that
resolution, coloured low to high on the project's topography palette and blended with a hillshade
as the project's maps draw it (`src/data/elevation.webp`, written by `scripts/terrain.py`). The
site's elevation shows only while no variable is shown, as its colours would read as a variable's;
with one, the site keeps the plain relief inside its outline, and points with no value are not drawn.

The site shows seasonal summaries of the project's measurements, one value per position, season
and depth or chamber setting, in `src/data/site.json`: soil moisture and temperature at 15 and
60 cm, soil redox at the depths given to its four channels, and CO₂ and CH₄ fluxes for covered and
uncovered chambers. The seasons are three months each (winter December to February), named with
their year and laid along the timeline in date order: spring and summer 2025, which hold the first
gas chamber visits, then the six periods of the project's seasonal soil table, autumn 2025 to winter
2026/27, with the re-wetting of mid October to mid November 2025 marked on the rail as one vertical
line where it ended. A chamber visit is one day's runs, so a flux season is the mean of its visit
days, while the soil loggers record continuously. Moisture and
temperature are the project's own seasonal values; redox and the fluxes are the seasonal means of
the raw measurements, each day's readings averaged first, the fluxes from a linear fit of the
chamber's concentration over each run. The variable menu offers only the variables the data holds
values of, and the map opens on the latest season with a value. Choosing a variable or an option
that has no value in the season shown moves the timeline to the next later season that has one, or
else the latest earlier one.

Every variable is interpolated the same way, by the project's own mapping method
(`src/utils/gaussianMap.js`): a 2 m Swiss LV95 grid inside the site outline, each value spread over
the cells within 15 m of it by a Gaussian footprint (sigma 5 m, total weight 50), and the field the
solution of a graph Laplacian over neighbouring cells, its edges reflective, plus those weights. The
field stays within the values given, and a change of units or zero point changes only its legend.
The 2D map and the top-down scene draw it under the points and read it on hover, and the 3D layers
are drawn from it. Each map's colours span its own values; the 3D layers share one scale over their
depths, so they compare.

`scripts/fields.mjs` writes every map as the numbers it is drawn from, by the same code on the same
data, so the maps can be checked outside the browser: one CSV per variable, season and option, with
columns east, north (Swiss LV95, metres) and value, a row per node of the 2 m grid inside the outline.

```bash
node scripts/fields.mjs src/data/site.json fields/
```

`scripts/terrain.py` writes the height grids, `src/data/terrain.json` for the site and
`src/data/surroundings.json` around it. It needs the GDAL command-line tools:

```bash
python3 scripts/terrain.py
```

`scripts/tower.py` writes the tower model, `src/data/tower.glb`, from its CAD STEP file: the parts
under 50 mm are dropped and the rest meshed to its outline and joins, 2.5 m tall. The 3D view stands
it near the middle of the polygon, true to size close in and at least 56 px tall further out. The
script also draws the 2D map's icon of it from the same mesh (`src/data/tower-icon.png`), shown at
the same spot. It needs FreeCAD's Python modules, NumPy and Matplotlib:

```bash
python3 scripts/tower.py path/to/Tower.stp
```

The landing page's background loop, `src/assets/balmoos.mp4`, is the project's drone lidar footage of
the site: summer at the left and winter at the right of one frame, which the two flights' identical
camera paths let meet at a soft seam. It is the calmest 12 s of the flight slowed to half speed with
interpolated frames, its last 3 s dissolved into its first, at 960x540, 30 fps and about 4.4 MB in one
H.264 file. Its first frame, `src/assets/balmoos.jpg`, shows at once and cross-fades into the video
once it plays; both are bundled, so a changed file gets a new name and no browser keeps a stale copy.

`scripts/flyover/` renders an earlier background loop, made in place of footage: a drone's view
of the site about 250 m up, rendered from swisstopo data, not filmed. It glides slowly in one straight
line at a constant speed, without turning or zooming (the motions that make moving pictures
sickening), and its last seconds dissolve into its first so that it loops. The trees and buildings are
the swissSURFACE3D lidar points, coloured from the SWISSIMAGE aerial photo and drawn as soft splats
that blend into a canopy, over the swissALTI3D ground. The render runs on the GPU at three times the
size, averaging several exposures per frame, so nothing flickers; it keeps the loop near-lossless
in the cache and encodes the web video from it, a 15 s loop at 1280x720, 60 fps and 2.7 MB in two
passes, with its first frame as the still. The page shows that still at once, starts the
video only after the rest of the page has loaded, and fades it to 0.55 opacity over its backdrop,
which lowers the contrast of compression artifacts with it: scored with VMAF as the page shows it,
the 2.7 MB loop came within a point of a 30 s, 8 MB loop at full opacity. `fetch.py` downloads what it needs (about 3.5 GB
unpacked) into a cache, `~/.cache/rewetflux-flyover` unless `--cache` says otherwise, and skips what
is already there; `points.py` colours the points; `render.py` renders and encodes the video. The
camera, the glide and the encoding are constants at the top of `render.py`; `--altitude`, `--pitch`
and `--fps` override the camera, `--still FRAME OUT.png` renders one frame to check a change, and
`--encode-only` re-encodes the cached loop. It needs the GDAL command-line tools, ffmpeg, an
EGL-capable GPU driver and the packages in `scripts/flyover/requirements.txt`:

```bash
python3 -m venv .venv && .venv/bin/pip install -r scripts/flyover/requirements.txt
.venv/bin/python scripts/flyover/fetch.py
.venv/bin/python scripts/flyover/points.py
.venv/bin/python scripts/flyover/render.py --list-devices   # pick the GPU
.venv/bin/python scripts/flyover/render.py --device 1
```

## Browser tests

`yarn test` runs the unit tests in jsdom, which has no layout. The checks that need one run in
Firefox through Playwright (`e2e/`): panels do not overlap at 1430x830 and 1024x700 with each
rail popup open, visible text meets WCAG AA against its composed background, no position marker
opens under a panel at 1430x830, 1024x700 and 800x600, the Variable popup opens on hover and
stays open across the gap to it and a brief stray of the pointer, and the depth gauge sits inside
the rail. Map tiles are answered with a flat `#e8e8e8` tile, so the tests need
no network. The selectors are named once, in `e2e/selectors.js`.

Install the browser once, then build and run:

    npx playwright install firefox
    yarn build
    yarn test:e2e

The tests serve `dist/` with `vite preview` on port 4173.

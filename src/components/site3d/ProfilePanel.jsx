import { useEffect, useRef, useState } from 'react';
import { FONT, FONT_SIZE, theme } from '../../theme';
import { hexChannels } from './fields';

const WIDTH = 440;
const HEIGHT = 170;
// The compact panel's drawn height, and the px it leaves at each side of the scene.
const COMPACT_HEIGHT = 112;
// On a scene shorter than SHORT_SCENE px, a phone held sideways, the panel takes at most this
// share of the scene's width and this height.
const SHORT_SCENE = 500;
const SHORT_SHARE = 0.45;
const SHORT_HEIGHT = 84;
const COMPACT_SIDE = 8;
// The panel's own padding across, both sides together.
const PANEL_PADDING = 20;
const MARGIN = { left: 44, right: 46, top: 10, bottom: 22 };
// The soil column's drawn depth in px under the ground line, for the deepest slice.
const COLUMN = 36;
const SOIL_BAND = 2;
// The drawn height in px of each depth's band.
const BAND = 4;

function draw(canvas, samples, colour, base, layers, width, height) {
  const depths = layers.map(l => l.depth);
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const context = canvas.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  if (samples.length < 2) return null;

  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = height - MARGIN.top - MARGIN.bottom;
  const length = samples[samples.length - 1].distance;
  const grounds = samples.map(s => s.ground);
  const low = Math.min(...grounds);
  const high = Math.max(...grounds);
  const perMetre = (plotHeight - COLUMN - 4) / Math.max(1, high - low);
  const x = distance => MARGIN.left + (distance / length) * plotWidth;
  const y = ground => MARGIN.top + (high - ground) * perMetre;
  const deepest = depths[depths.length - 1];
  const span = deepest - depths[0];
  // A depth's band centre under the ground line: the shallowest band lies on the ground, the deepest
  // ends the column; a single layer lies on the ground.
  const below = depth => BAND / 2 + (span > 0 ? ((depth - depths[0]) / span) * (COLUMN - BAND) : 0);

  // Under each pixel column, from the nearest sample: a soil band under the ground and, inside the
  // polygon, a thin band at each depth in that depth's colour, the gaps between them left open.
  const pixels = context.createImageData(Math.round(plotWidth * ratio), Math.round(plotHeight * ratio));
  const soil = hexChannels(theme.soilCut);
  const missing = hexChannels(theme.disabled);
  const paint = (px, from, rows, rgb) => {
    for (let row = Math.max(0, from); row < from + rows && row < pixels.height; row++) {
      pixels.data.set([...rgb, 255], (row * pixels.width + px) * 4);
    }
  };
  const band = Math.max(1, Math.round(BAND * ratio));
  for (let px = 0; px < pixels.width; px++) {
    const s = samples[Math.round((px / (pixels.width - 1)) * (samples.length - 1))];
    const top = Math.round((y(s.ground) - MARGIN.top) * ratio);
    if (!s.inside) {
      paint(px, top, Math.round(SOIL_BAND * ratio), soil);
      continue;
    }
    depths.forEach((depth, k) => {
      const centre = top + Math.round(below(depth) * ratio);
      paint(px, centre - Math.floor(band / 2), band, Number.isFinite(s.values[k]) ? colour(s.values[k]) : missing);
    });
  }
  context.putImageData(pixels, MARGIN.left * ratio, MARGIN.top * ratio);

  context.strokeStyle = theme.white;
  context.lineWidth = 1.5;
  context.beginPath();
  samples.forEach((s, k) => (k ? context.lineTo(x(s.distance), y(s.ground)) : context.moveTo(x(s.distance), y(s.ground))));
  context.stroke();

  context.fillStyle = theme.muted;
  context.font = `${FONT_SIZE.small}px ${FONT}`;
  context.textAlign = 'right';
  context.textBaseline = 'middle';
  context.fillText(`${Math.round(base + high)} m`, MARGIN.left - 6, y(high));
  context.fillText(`${Math.round(base + low)} m`, MARGIN.left - 6, y(low));
  context.textBaseline = 'top';
  context.textAlign = 'left';
  context.fillText('0 m', MARGIN.left, height - MARGIN.bottom + 6);
  context.textAlign = 'right';
  context.fillText(`${Math.round(length)} m`, width - MARGIN.right, height - MARGIN.bottom + 6);

  // The depth key at the right: the soil column's ticks under the last inside sample's ground.
  const last = [...samples].reverse().find(s => s.inside) ?? samples[samples.length - 1];
  const keyX = width - MARGIN.right + 8;
  const keyTop = y(last.ground);
  context.strokeStyle = theme.muted;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(keyX, keyTop);
  context.lineTo(keyX, keyTop + COLUMN);
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  for (const depth of depths) {
    const ty = keyTop + below(depth);
    context.moveTo(keyX, ty);
    context.lineTo(keyX + 4, ty);
  }
  context.stroke();
  if (span > 0) {
    context.fillText(`${depths[0]}`, keyX + 7, keyTop + below(depths[0]));
    context.fillText(layers[layers.length - 1].label, keyX + 7, keyTop + below(deepest));
  } else context.fillText(layers[0].label, keyX + 7, keyTop + below(deepest));
  // The column is drawn COLUMN px deep for the deepest slice; the ground at `perMetre` px per m.
  return deepest > 0 ? Math.round(COLUMN / (deepest / 100) / perMetre) : null;
}

// The size the compact panel's drawing takes: the scene's width less the sides, at most the full
// width, and on a short scene a share of its width and lower.
function useFitSize(panel, compact) {
  const [size, setSize] = useState(null);
  useEffect(() => {
    const host = panel.current?.parentElement;
    if (!compact || !host) return undefined;
    const fit = () => {
      const short = host.clientHeight < SHORT_SCENE;
      const room = short ? host.clientWidth * SHORT_SHARE : host.clientWidth - 2 * COMPACT_SIDE - PANEL_PADDING;
      setSize({ width: Math.round(Math.max(200, Math.min(WIDTH, room))), height: short ? SHORT_HEIGHT : COMPACT_HEIGHT });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    return () => observer.disconnect();
  }, [panel, compact]);
  return size ?? { width: WIDTH, height: COMPACT_HEIGHT };
}

/**
 * The cross-section as a profile: the ground line along the cut and a band per layer under it,
 * `layers` the variable's slices, `[{ depth, label }]` shallowest first. `compact`, on the phone
 * layout, draws it as wide as the scene allows and lower, and its title folds it away and back.
 */
export default function ProfilePanel({ samples, colour, base, layers, compact = false }) {
  const canvas = useRef(null);
  const exaggeration = useRef(null);
  const panel = useRef(null);
  const [folded, setFolded] = useState(false);
  const fit = useFitSize(panel, compact);
  const width = compact ? fit.width : WIDTH;
  const height = compact ? fit.height : HEIGHT;
  const shown = !(compact && folded);
  useEffect(() => {
    if (!shown) return;
    const factor = draw(canvas.current, samples, colour, base, layers, width, height);
    if (exaggeration.current) exaggeration.current.textContent = factor ? `soil column ×${factor}` : '';
  }, [samples, colour, base, layers, width, height, shown]);
  if (compact) {
    return (
      <div ref={panel} className={`site3d-profile compact${folded ? ' folded' : ''}`}>
        <button
          type="button"
          className="site3d-profile-title"
          aria-expanded={!folded}
          onClick={() => setFolded(f => !f)}
        >
          Cross-section {shown && <span ref={exaggeration} className="site3d-profile-note" />}
          <span className="site3d-profile-fold" aria-hidden="true" />
        </button>
        {shown && (
          <canvas ref={canvas} role="img" aria-label="Cross-section profile" style={{ width, height }} />
        )}
      </div>
    );
  }
  return (
    <div className="site3d-profile" role="img" aria-label="Cross-section profile">
      <div className="site3d-profile-title">
        Cross-section <span ref={exaggeration} className="site3d-profile-note" />
      </div>
      <canvas ref={canvas} style={{ width: WIDTH, height: HEIGHT }} />
    </div>
  );
}

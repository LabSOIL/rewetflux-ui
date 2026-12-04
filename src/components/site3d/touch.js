// Touch gestures on the scene, as pure steps over finger positions in screen pixels, [x, y] with y down.

/** A touch that moves no further than this, in px, and lifts within TAP_MS, is a tap. */
export const TAP_PIXELS = 10;
export const TAP_MS = 500;
/** How far a finger of two moves, in px, before the gesture is read as a tilt or as a pinch. */
export const DECIDE_PIXELS = 10;
/** The twist, in radians, a pinch takes before it turns the view, so a plain pinch does not turn it. */
export const TWIST_START = 0.14;
/** A two-finger tilt moves both fingers this many times further up or down than across. */
const TILT_STEEPNESS = 2;

const centreOf = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const spanOf = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const angleOf = ([a, b]) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const wrap = angle => ((((angle + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

/** Whether a touch from `down` to `up`, each `{ x, y, time }`, is a tap. */
export function isTap(down, up) {
  return Math.hypot(up.x - down.x, up.y - down.y) <= TAP_PIXELS && up.time - down.time <= TAP_MS;
}

/**
 * How a two-finger gesture reads once both fingers have moved from `start`, one DECIDE_PIXELS: 'tilt' when
 * both fingers, side by side, move up or down together; 'pinch' (zoom, twist and move) otherwise;
 * null until then.
 */
export function twoFingerMode(start, now) {
  const moves = start.map((p, k) => [now[k][0] - p[0], now[k][1] - p[1]]);
  const lengths = moves.map(([dx, dy]) => Math.hypot(dx, dy));
  // The fingers' moves arrive one at a time: the gesture waits for both, unless one alone has gone
  // far, which is a pinch about the other.
  const far = Math.max(...lengths);
  if (far < DECIDE_PIXELS || (Math.min(...lengths) < DECIDE_PIXELS / 2 && far < 3 * DECIDE_PIXELS)) return null;
  const [a, b] = start;
  const sideBySide = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
  const together = Math.sign(moves[0][1]) === Math.sign(moves[1][1]) && moves[0][1] !== 0;
  const upright = moves.every(([dx, dy]) => Math.abs(dy) >= TILT_STEEPNESS * Math.abs(dx));
  return sideBySide && together && upright ? 'tilt' : 'pinch';
}

/** A two-finger gesture as the fingers come down at `points`, two [x, y]. */
export function startGesture(points) {
  return { start: points, last: points, mode: null, twist: 0, turning: false };
}

/**
 * One step of a two-finger gesture to the fingers at `points`. Returns the next `state` and what
 * the step does to the view: `from` and `to`, the fingers' centre before and after; `scale`, how
 * many times further apart the fingers are (over 1 zooms in); `twist`, the radians they turned
 * clockwise on screen; and `tilt`, the px their centre moved down. A tilt step only tilts; a pinch
 * step moves, zooms and, past TWIST_START of turning, turns; an undecided step does nothing.
 */
export function stepGesture(state, points) {
  const mode = state.mode ?? twoFingerMode(state.start, points);
  const from = centreOf(state.last);
  const to = centreOf(points);
  const idle = { from, to, scale: 1, twist: 0, tilt: 0 };
  if (!mode) return { state, ...idle };
  const next = { ...state, mode, last: points };
  if (mode === 'tilt') return { state: next, ...idle, from: to, tilt: to[1] - from[1] };
  const before = spanOf(state.last);
  const scale = before > 0 ? spanOf(points) / before : 1;
  const turned = wrap(angleOf(points) - angleOf(state.last));
  next.twist = state.twist + turned;
  next.turning = state.turning || Math.abs(next.twist) >= TWIST_START;
  return { state: next, from, to, scale, twist: next.turning ? turned : 0, tilt: 0 };
}

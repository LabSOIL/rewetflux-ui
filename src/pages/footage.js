import { SEASONS } from '../utils/seasons';

/**
 * The background loop's seasons over its time, as `scripts/lidar_loop.sh` builds it: the summer
 * flight, a dissolve into the winter flight along the same path, winter, and a dissolve back. Each
 * dissolve runs from `from` to `to`, in seconds of the loop, eased as the script eases it.
 * Rebuilding the loop with other timings means changing these.
 */
export const FOOTAGE_DISSOLVES = [
  { from: 1, to: 9 },
  { from: 15, to: 23 },
];

const eased = (time, { from, to }) => {
  const t = Math.min(1, Math.max(0, (time - from) / (to - from)));
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
};

/** Winter's share of the frame at `time` seconds into the loop, from 0 (summer) to 1 (winter); 0 before it plays. */
export function winterShare(time) {
  if (!Number.isFinite(time)) return 0;
  const [into, back] = FOOTAGE_DISSOLVES;
  return eased(time, into) - eased(time, back);
}

const seasonLabel = key => SEASONS.find(s => s.key === key).label;

/** The seasons the two flights fall in, as the map names them: the summer flight's and the winter flight's. */
export const FOOTAGE_SEASONS = { summer: seasonLabel('2025-summer'), winter: seasonLabel('2025-winter') };

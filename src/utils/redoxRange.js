import { getSeasonalAt } from '../data';
import { SEASONS } from './seasons';
import { PROFILE_TYPE_FOR_DATA } from './colourMap';

/**
 * The redox range the map's legend and markers use: over the redox sensors' readings at a depth in
 * every season, so a colour stands for the same potential whichever season shows. `{ min: 0, max: 1 }`
 * when there are none. The 2D map and the 3D scene both read it, so their colours agree.
 */
export function redoxRange(sensors, depth, readingOf = getSeasonalAt) {
  const values = sensors
    .filter(s => s.profile_type === PROFILE_TYPE_FOR_DATA.Redox)
    .flatMap(s => SEASONS.map(({ key }) => readingOf(s.id, 'redox', depth, key)))
    .filter(v => v != null);
  if (values.length === 0) return { min: 0, max: 1 };
  return { min: Math.min(...values), max: Math.max(...values) };
}

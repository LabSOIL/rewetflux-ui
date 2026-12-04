import { getSeasonalAt } from '../data';
import { PROFILE_TYPE_FOR_DATA } from './colourMap';

/**
 * The redox range the map's legend and markers use: over the redox sensors' readings at a depth in
 * the season shown, so each map spans its own values, as the project's maps do. `{ min: 0, max: 1 }`
 * when there are none. The 2D map and the 3D scene both read it, so their colours agree.
 */
export function redoxRange(sensors, depth, season, readingOf = getSeasonalAt) {
  const values = sensors
    .filter(s => s.profile_type === PROFILE_TYPE_FOR_DATA.Redox)
    .map(s => readingOf(s.id, 'redox', depth, season))
    .filter(v => v != null);
  if (values.length === 0) return { min: 0, max: 1 };
  return { min: Math.min(...values), max: Math.max(...values) };
}

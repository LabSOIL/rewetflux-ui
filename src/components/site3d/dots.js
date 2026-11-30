import { getSeasonalAt, getSeasonalDays } from '../../data';
import { PROFILE_TYPE_FOR_DATA, VARIABLE_FOR_LAYER, basisText, positionColour, valueText } from '../../utils/colourMap';

/**
 * The position dots of the top-down scene for a layer (`CO2`, `CH4`, `Temperature`, `Moisture` or `Redox`): each
 * sensor of the layer's profile type, by name, coloured by its reading at the depth and season on the
 * layer's legend, the same colour, reading text and basis of the reading as its marker on the 2D
 * map. `readingOf` reads a sensor's value and `daysOf` the days it rests on; both default to the
 * built-in data.
 */
export function positionDots({ layer, legend, sensors, depth, season, readingOf = getSeasonalAt, daysOf = getSeasonalDays }) {
  const profileType = PROFILE_TYPE_FOR_DATA[layer];
  const variable = VARIABLE_FOR_LAYER[layer];
  const ofType = sensors.filter(s => s.profile_type === profileType);
  const readings = new Map(ofType.map(s => [s.name, readingOf(s.id, variable, depth, season)]));
  const bases = new Map(ofType.map(s => [s.name, basisText(layer, daysOf(s.id, variable, depth, season))]));
  return {
    colours: Object.fromEntries([...readings].map(([name, value]) => [name, positionColour(legend, value)])),
    reading: name => (readings.has(name) ? valueText(layer, readings.get(name), depth) : null),
    basis: name => bases.get(name) ?? null,
  };
}

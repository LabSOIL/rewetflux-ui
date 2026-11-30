import { getSeasonalAt } from '../../data';
import { PROFILE_TYPE_FOR_DATA, VARIABLE_FOR_LAYER, positionColour, valueText } from '../../utils/colourMap';

/**
 * The position dots of the top-down scene for a layer (`CO2`, `CH4`, `Temperature`, `Moisture` or `Redox`): each
 * sensor of the layer's profile type, by name, coloured by its reading at the depth and season on the
 * layer's legend, the same colour and reading text as its marker on the 2D map. `readingOf` reads a
 * sensor's value and defaults to the built-in data.
 */
export function positionDots({ layer, legend, sensors, depth, season, readingOf = getSeasonalAt }) {
  const profileType = PROFILE_TYPE_FOR_DATA[layer];
  const readings = new Map(
    sensors
      .filter(s => s.profile_type === profileType)
      .map(s => [s.name, readingOf(s.id, VARIABLE_FOR_LAYER[layer], depth, season)]),
  );
  return {
    colours: Object.fromEntries([...readings].map(([name, value]) => [name, positionColour(legend, value)])),
    reading: name => (readings.has(name) ? valueText(layer, readings.get(name), depth) : null),
  };
}

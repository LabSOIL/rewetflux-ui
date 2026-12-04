import { openingSeason, seasonWithData } from './seasons';

// What the side panel offers: five variables, each with the option that qualifies it
// (a depth in cm, or the chamber setting for a flux).

export const VARIABLES = [
  { key: 'co2', label: 'CO₂ flux', kind: 'setting' },
  { key: 'ch4', label: 'CH₄ flux', kind: 'setting' },
  { key: 'redox', label: 'Redox', kind: 'depth' },
  { key: 'temperature', label: 'Temperature', kind: 'depth' },
  { key: 'moisture', label: 'Moisture', kind: 'depth' },
];

export const FLUX_SETTINGS = ['uncovered', 'covered'];

/** The variables the data holds a value of in some season, in the panel's order: the only ones offered. */
export const variablesWithData = (seasonsOf = () => []) => VARIABLES.filter(v => seasonsOf(v.key).length > 0);

/**
 * The options a variable offers: { kind: 'depth' | 'setting', values }. A flux offers both chamber
 * settings; any other variable the depths in cm it has values at, shallowest first, from `optionsOf`
 * (a variable's options in the data), so no depth is offered that the data does not hold.
 */
export function optionsFor(variable, optionsOf = () => []) {
  const kind = VARIABLES.find(v => v.key === variable)?.kind ?? 'depth';
  if (variable == null) return { kind, values: [] };
  if (kind === 'setting') return { kind, values: FLUX_SETTINGS };
  const depths = optionsOf(variable).filter(Number.isFinite);
  return { kind, values: [...new Set(depths)].sort((a, b) => a - b) };
}

/**
 * Switches variable; the option stays when the new variable offers it, else it resets to the first.
 * Given `seasonsOf` (a variable's and option's seasons with values), a season with no value of the
 * new variable moves to the next that has one, so the map is never left blank.
 */
export function selectVariable(selection, variable, optionsOf, seasonsOf) {
  const { values } = optionsFor(variable, optionsOf);
  const option = values.includes(selection.option) ? selection.option : (values[0] ?? null);
  const season = seasonsOf ? seasonWithData(selection.season, seasonsOf(variable, option)) : selection.season;
  return { variable, option, season };
}

/**
 * The selection the site opens on: `variable` at its first option, in the earliest season with a
 * value of it there (`seasonsOf`, a variable's and option's seasons with values).
 */
export function openingSelection(variable, optionsOf, seasonsOf) {
  const option = optionsFor(variable, optionsOf).values[0] ?? null;
  return { variable, option, season: openingSeason(variable ? seasonsOf(variable, option) : []) };
}

/** The label of an option: a depth in cm, or the chamber setting capitalised. */
export function optionLabel(kind, value) {
  return kind === 'setting' ? value.charAt(0).toUpperCase() + value.slice(1) : `${value} cm`;
}

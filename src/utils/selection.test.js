import { describe, expect, it } from 'vitest';
import { VARIABLES, optionsFor, selectVariable } from './selection';

// The options each variable has values at, as the data source gives them, unordered.
const DATA_OPTIONS = { redox: [30, 10, 60], temperature: [60, 15], moisture: [60, 15] };
const optionsOf = variable => DATA_OPTIONS[variable] ?? [];

describe('VARIABLES', () => {
  it('lists the three fluxes, redox, temperature and moisture', () => {
    expect(VARIABLES.map(v => v.key)).toEqual(['co2', 'ch4', 'redox', 'temperature', 'moisture']);
  });
});

describe('optionsFor', () => {
  it('offers the redox depths the data holds, shallowest first', () => {
    expect(optionsFor('redox', optionsOf)).toEqual({ kind: 'depth', values: [10, 30, 60] });
  });

  it('offers no redox depth when the data holds none', () => {
    expect(optionsFor('redox', () => [])).toEqual({ kind: 'depth', values: [] });
  });

  it('offers covered and uncovered for each flux', () => {
    for (const key of ['co2', 'ch4']) {
      expect(optionsFor(key, optionsOf)).toEqual({ kind: 'setting', values: ['uncovered', 'covered'] });
    }
  });

  it('offers the logger depths the data holds, shallowest first', () => {
    expect(optionsFor('temperature', optionsOf)).toEqual({ kind: 'depth', values: [15, 60] });
    expect(optionsFor('moisture', optionsOf)).toEqual({ kind: 'depth', values: [15, 60] });
  });
});

describe('selectVariable', () => {
  // The seasons each variable has values in, at any option.
  const SEASONS_OF = { co2: ['2026-spring', '2026-summer'], redox: ['2025-autumn', '2025-winter', '2026-spring', '2026-summer'] };
  const seasonsOf = variable => SEASONS_OF[variable] ?? [];

  it("moves to the next season with a value of the new variable when the season shown has none", () => {
    const from = { variable: 'redox', option: 15, season: '2025-autumn' };
    expect(selectVariable(from, 'co2', optionsOf, seasonsOf)).toEqual({ variable: 'co2', option: 'uncovered', season: '2026-spring' });
    expect(selectVariable({ ...from, season: '2026-summer' }, 'co2', optionsOf, seasonsOf).season).toBe('2026-summer');
  });

  it('keeps the option when the new variable offers it', () => {
    const from = { variable: 'temperature', option: 60 };
    expect(selectVariable(from, 'redox', optionsOf)).toEqual({ variable: 'redox', option: 60 });
  });

  it('resets a depth the new variable lacks to its first option', () => {
    const from = { variable: 'redox', option: 30 };
    expect(selectVariable(from, 'temperature', optionsOf)).toEqual({ variable: 'temperature', option: 15 });
  });

  it('resets to a setting when moving from a depth to a flux', () => {
    const from = { variable: 'redox', option: 5 };
    expect(selectVariable(from, 'co2', optionsOf)).toEqual({ variable: 'co2', option: 'uncovered' });
  });

  it('keeps the setting between fluxes', () => {
    const from = { variable: 'co2', option: 'covered' };
    expect(selectVariable(from, 'ch4', optionsOf)).toEqual({ variable: 'ch4', option: 'covered' });
  });
});

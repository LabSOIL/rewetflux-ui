import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { openingSelection, optionsFor, selectVariable, variablesWithData } from '../utils/selection';
import { seasonWithData } from '../utils/seasons';
import { OPENING_VARIABLE, getOptions, getSeasonsWithData } from '../data';

const SelectionContext = createContext(null);

const BUILT_IN = { getOptions, getSeasonsWithData };

/**
 * Holds the selected variable, its option (depth in cm, or chamber setting) and the selected season
 * for the panel and the map. It opens on the CO₂ flux in the earliest season with a value of it at
 * its first option. The season stays as the variable or option changes, so every variable can be compared in the same season, unless
 * the new one has no value in it: then it moves to the next season that has one. `withData` is the
 * set of seasons in which the selected variable has a value at its option, and `variables` those the
 * data holds values of, the only ones offered. `source` is the data the
 * options and seasons are read from: the built-in data unless given.
 */
export function SelectionProvider({ source = BUILT_IN, initial = { variable: OPENING_VARIABLE }, children }) {
  const [selection, setSelection] = useState(() => {
    const opening = openingSelection(initial.variable, source.getOptions, source.getSeasonsWithData);
    const option = initial.option !== undefined ? initial.option : opening.option;
    return { variable: initial.variable, option, season: initial.season ?? opening.season };
  });

  const selectVariableKey = useCallback(
    variable =>
      setSelection(current => ({ ...current, ...selectVariable(current, variable, source.getOptions, source.getSeasonsWithData) })),
    [source],
  );
  const selectOption = useCallback(
    option =>
      setSelection(current => ({
        ...current,
        option,
        season: seasonWithData(current.season, source.getSeasonsWithData(current.variable, option)),
      })),
    [source],
  );
  const selectSeason = useCallback(season => setSelection(current => ({ ...current, season })), []);
  const options = useMemo(() => optionsFor(selection.variable, source.getOptions), [selection.variable, source]);
  const withData = useMemo(
    () => new Set(selection.variable ? source.getSeasonsWithData(selection.variable, selection.option) : []),
    [source, selection.variable, selection.option],
  );

  // The variables offered: those the data holds values of.
  const variables = useMemo(() => variablesWithData(source.getSeasonsWithData), [source]);

  const value = useMemo(
    () => ({ ...selection, options, withData, variables, selectVariable: selectVariableKey, selectOption, selectSeason }),
    [selection, options, withData, variables, selectVariableKey, selectOption, selectSeason],
  );
  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}

export function useSelection() {
  const value = useContext(SelectionContext);
  if (!value) throw new Error('useSelection needs a SelectionProvider');
  return value;
}

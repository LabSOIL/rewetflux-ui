import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { optionsFor, selectVariable } from '../utils/selection';
import { openingSeason } from '../utils/seasons';
import { seasonsWithData } from '../data';

const SelectionContext = createContext(null);

/**
 * Holds the selected variable, its option (depth in cm, or chamber setting) and the selected season
 * for the panel and the map. The season opens on the one of the variable's latest reading, and stays
 * as the variable changes, so every variable can be compared in the same season. `withData` is the
 * set of seasons in which the selected variable has a reading at its option.
 */
export function SelectionProvider({ sensors, initial = { variable: 'redox', option: 5 }, children }) {
  const [selection, setSelection] = useState(() => ({
    ...initial,
    season: initial.season ?? openingSeason(initial.variable, sensors),
  }));

  const selectVariableKey = useCallback(
    variable => setSelection(current => ({ ...current, ...selectVariable(current, variable, sensors) })),
    [sensors],
  );
  const selectOption = useCallback(
    option => setSelection(current => ({ ...current, option })),
    [],
  );
  const selectSeason = useCallback(season => setSelection(current => ({ ...current, season })), []);
  const options = useMemo(() => optionsFor(selection.variable, sensors), [selection.variable, sensors]);
  const withData = useMemo(
    () => new Set(selection.variable ? seasonsWithData(sensors, selection.variable, selection.option) : []),
    [sensors, selection.variable, selection.option],
  );

  const value = useMemo(
    () => ({ ...selection, options, withData, selectVariable: selectVariableKey, selectOption, selectSeason }),
    [selection, options, withData, selectVariableKey, selectOption, selectSeason],
  );
  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}

export function useSelection() {
  const value = useContext(SelectionContext);
  if (!value) throw new Error('useSelection needs a SelectionProvider');
  return value;
}

// The seasons the map steps through: the project aggregates each variable over three months, one
// value per season. Winter takes December with the January and February after it.

export const SEASONS = [
  { key: 'winter', label: 'Winter', months: [12, 1, 2] },
  { key: 'spring', label: 'Spring', months: [3, 4, 5] },
  { key: 'summer', label: 'Summer', months: [6, 7, 8] },
  { key: 'autumn', label: 'Autumn', months: [9, 10, 11] },
];

/** The season the map opens on: the first, in the order above, of `withData` (keys of seasons with values), or summer. */
export function openingSeason(withData = []) {
  return SEASONS.find(({ key }) => withData.includes(key))?.key ?? 'summer';
}

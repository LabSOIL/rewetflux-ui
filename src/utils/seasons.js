// The seasons the map steps through, in date order: the project aggregates each variable over three
// months, one value per season. Winter takes December with the January and February after it, and
// is keyed by December's year. They are the six periods of the project's seasonal soil table, from
// autumn 2025, the season the site was re-wetted in, to winter 2026/27, after the spring and summer
// 2025 of the first gas chamber visits.

const NAMES = { winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn' };
const season = (year, name) => ({
  key: `${year}-${name}`,
  label: name === 'winter' ? `Winter ${year}/${String(year + 1).slice(2)}` : `${NAMES[name]} ${year}`,
});

export const SEASONS = [
  season(2025, 'spring'),
  season(2025, 'summer'),
  season(2025, 'autumn'),
  season(2025, 'winter'),
  season(2026, 'spring'),
  season(2026, 'summer'),
  season(2026, 'autumn'),
  season(2026, 'winter'),
];

/** When the site was re-wetted, as [year, month, day]: mid October to mid November 2025. */
export const REWETTING = { from: [2025, 10, 15], to: [2025, 11, 15] };

/**
 * Where a date falls along the timeline, in steps between stops: each stop stands at the middle of its
 * season (the 15th of its middle month), and a step is the season's three months.
 */
export function timelineAt([year, month, day]) {
  const [firstYear, firstName] = SEASONS[0].key.split('-');
  const middle = { winter: 1, spring: 4, summer: 7, autumn: 10 }[firstName];
  const firstMiddle = Number(firstYear) * 12 + middle - 1 + (firstName === 'winter' ? 12 : 0);
  return (year * 12 + month - 1 + (day - 15) / 30 - firstMiddle) / 3;
}

/**
 * The season to show of a variable with values in `withData` (season keys): `season` itself when it
 * has a value, else the next later one that has, else the latest earlier one; `season` when none has.
 */
export function seasonWithData(season, withData = []) {
  if (!withData.length || withData.includes(season)) return season;
  const from = SEASONS.findIndex(({ key }) => key === season);
  const later = SEASONS.slice(from + 1).find(({ key }) => withData.includes(key));
  if (later) return later.key;
  const earlier = SEASONS.slice(0, Math.max(from, 0)).reverse().find(({ key }) => withData.includes(key));
  return earlier?.key ?? season;
}

/** The season the map opens on: the latest of `withData` (keys of seasons with values), or the last season. */
export function openingSeason(withData = []) {
  return [...SEASONS].reverse().find(({ key }) => withData.includes(key))?.key ?? SEASONS[SEASONS.length - 1].key;
}

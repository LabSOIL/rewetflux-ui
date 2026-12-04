import { describe, expect, it } from 'vitest';
import { SEASONS, openingSeason, seasonWithData } from './seasons';

describe('seasons', () => {
  it('runs winter, spring, summer, autumn, three months each, winter taking December', () => {
    expect(SEASONS.map(s => s.label)).toEqual(['Winter', 'Spring', 'Summer', 'Autumn']);
    expect(SEASONS.flatMap(s => s.months).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('opens on the first season with a value, in the order of the year above, or summer without one', () => {
    expect(openingSeason(['autumn', 'spring'])).toBe('spring');
    expect(openingSeason(['winter', 'summer'])).toBe('winter');
    expect(openingSeason([])).toBe('summer');
  });

  it('keeps a season with a value, else moves to the next with one along the timeline, round from autumn to winter', () => {
    expect(seasonWithData('winter', ['winter', 'summer'])).toBe('winter');
    expect(seasonWithData('winter', ['spring', 'summer'])).toBe('spring');
    expect(seasonWithData('summer', ['spring'])).toBe('spring');
    expect(seasonWithData('autumn', ['spring', 'summer'])).toBe('spring');
    expect(seasonWithData('spring', [])).toBe('spring');
  });
});

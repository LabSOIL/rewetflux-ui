import { describe, expect, it } from 'vitest';
import { REWETTING, SEASONS, openingSeason, seasonWithData, timelineAt } from './seasons';

describe('seasons', () => {
  it('runs in date order from spring 2025 to winter 2026/27, each season named with its year, winter keyed by December', () => {
    expect(SEASONS.map(s => s.label)).toEqual(['Spring 2025', 'Summer 2025', 'Autumn 2025', 'Winter 2025/26', 'Spring 2026', 'Summer 2026', 'Autumn 2026', 'Winter 2026/27']);
    expect(SEASONS.map(s => s.key)).toEqual(['2025-spring', '2025-summer', '2025-autumn', '2025-winter', '2026-spring', '2026-summer', '2026-autumn', '2026-winter']);
  });

  it('places a date between the stops, each stop at the middle of its season and a step its three months', () => {
    expect(timelineAt([2025, 4, 15])).toBeCloseTo(0, 5);
    expect(timelineAt([2025, 10, 15])).toBeCloseTo(2, 5);
    expect(timelineAt([2025, 11, 15])).toBeCloseTo(2 + 1 / 3, 5);
  });

  it('holds the re-wetting from mid October to mid November 2025', () => {
    expect(REWETTING).toEqual({ from: [2025, 10, 15], to: [2025, 11, 15] });
  });

  it('opens on the earliest season with a value, or the first season without one', () => {
    expect(openingSeason(['2026-spring', '2025-autumn'])).toBe('2025-autumn');
    expect(openingSeason([])).toBe('2025-spring');
  });

  it('keeps a season with a value, else moves to the next later one with a value, else the latest earlier one', () => {
    expect(seasonWithData('2025-winter', ['2025-winter'])).toBe('2025-winter');
    expect(seasonWithData('2025-winter', ['2025-autumn', '2026-spring'])).toBe('2026-spring');
    expect(seasonWithData('2026-autumn', ['2025-autumn', '2026-spring'])).toBe('2026-spring');
    expect(seasonWithData('2026-spring', [])).toBe('2026-spring');
  });
});

import { describe, expect, it } from 'vitest';
import { SEASONS, openingSeason, seasonOf } from './seasons';

describe('seasons', () => {
  it('runs winter, spring, summer, autumn, three months each, winter taking December', () => {
    expect(SEASONS.map(s => s.label)).toEqual(['Winter', 'Spring', 'Summer', 'Autumn']);
    expect(SEASONS.flatMap(s => s.months).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('gives the season of a day or a timestamp', () => {
    expect(seasonOf('2030-12-01')).toBe('winter');
    expect(seasonOf('2031-02-28T23:00:00Z')).toBe('winter');
    expect(seasonOf('2030-03-01')).toBe('spring');
    expect(seasonOf('2030-08-31')).toBe('summer');
    expect(seasonOf('2030-09-01T08:00:00Z')).toBe('autumn');
  });

  it('opens on the season of the layer’s latest reading, or summer without one', () => {
    const sensors = [
      {
        flux_data: [{ measured_on: '2030-07-10T09:00:00Z' }],
        redox_data: [{ measured_on: '2030-09-10T08:00:00Z' }, { measured_on: '2030-12-18T08:00:00Z' }],
        tms_profiles: [
          {
            start: '2030-04-28T00:00:00Z',
            parameters: [{ name: 'vwc', depth_cm: 5, values: [0.2, 0.2, 0.2, 0.2, null] }],
          },
        ],
      },
    ];
    expect(openingSeason('co2', sensors)).toBe('summer');
    expect(openingSeason('redox', sensors)).toBe('winter');
    expect(openingSeason('moisture', sensors)).toBe('spring');
    expect(openingSeason('temperature', sensors)).toBe('summer');
    expect(openingSeason('redox', [])).toBe('summer');
  });
});

import { describe, expect, it, vi } from 'vitest';
import { positionDots } from './dots';
import { variableLegend } from '../../utils/colourMap';

const sensors = [
  { id: 1, name: 'Probe A', profile_type: 'redox' },
  { id: 2, name: 'Probe B', profile_type: 'redox' },
  { id: 3, name: 'Chamber C', profile_type: 'chamber' },
  { id: 4, name: 'Logger D', profile_type: 'tms' },
];

const redoxLegend = variableLegend('Redox', { redoxMin: 0, redoxMax: 400 });

describe('positionDots', () => {
  it('colours the redox probes by their reading and leaves the chambers out', () => {
    const readingOf = vi.fn((id, variable) => (variable === 'redox' ? { 1: 120, 2: null }[id] : 15));
    const { colours } = positionDots({ layer: 'Redox', legend: redoxLegend, sensors, depth: 5, season: 'spring', readingOf });

    expect(colours['Probe A']).toMatch(/^#/);
    expect(colours['Probe A']).toBe(redoxLegend.colorScale(120).hex());
    expect(colours['Probe B']).toBeNull();
    expect(colours).not.toHaveProperty('Chamber C');
  });

  it('reads redox at the depth and season, with its unit as the 2D map names it', () => {
    const readingOf = vi.fn((id, variable) => (variable === 'redox' ? 120 : 15));
    const { reading } = positionDots({ layer: 'Redox', legend: redoxLegend, sensors, depth: 5, season: 'spring', readingOf });

    expect(readingOf).toHaveBeenCalledWith(1, 'redox', 5, 'spring');
    expect(reading('Probe A')).toBe('120.0 mV at 5 cm');
    expect(reading('Chamber C')).toBeNull();
  });

  it('colours temperature at the loggers, not the chambers or the probes', () => {
    const legend = variableLegend('Temperature', { values: [0, 20] });
    const readingOf = (id, variable) => (variable === 'temperature' ? 10 : 99);
    const { colours } = positionDots({ layer: 'Temperature', legend, sensors, depth: 15, season: 'summer', readingOf });

    expect(colours['Logger D']).toBe(legend.colorScale(10).hex());
    expect(colours).not.toHaveProperty('Chamber C');
    expect(colours).not.toHaveProperty('Probe A');
  });
});

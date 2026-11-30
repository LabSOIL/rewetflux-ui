import { describe, expect, it } from 'vitest';
import { scaleBar, towerScale } from './mapStyle';

describe('towerScale', () => {
  it('is full size close in, halves per zoom level out to a quarter, and hides at country scale', () => {
    expect(towerScale(19)).toBe(1);
    expect(towerScale(17)).toBe(1);
    expect(towerScale(16)).toBe(0.5);
    expect(towerScale(15)).toBe(0.25);
    expect(towerScale(13)).toBe(0.25);
    expect(towerScale(12)).toBeNull();
    expect(towerScale(8)).toBeNull();
  });

  it('gives the scale bar a round length at or under its longest width, as the map labels it', () => {
    expect(scaleBar(0.5)).toEqual({ width: 200, label: '100 m' });
    expect(scaleBar(0.3)).toEqual({ width: 167, label: '50 m' });
    expect(scaleBar(10)).toEqual({ width: 200, label: '2 km' });
  });
});

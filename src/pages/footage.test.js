import { describe, expect, it } from 'vitest';
import { FOOTAGE_SEASONS, winterShare } from './footage';

describe('winterShare', () => {
  it('is summer, dissolves into winter, holds, and dissolves back, as the loop does', () => {
    expect(winterShare(0)).toBe(0);
    expect(winterShare(1)).toBe(0);
    expect(winterShare(5)).toBeCloseTo(0.5);
    expect(winterShare(9)).toBe(1);
    expect(winterShare(12)).toBe(1);
    expect(winterShare(19)).toBeCloseTo(0.5);
    expect(winterShare(23)).toBe(0);
    expect(winterShare(31.9)).toBe(0);
    expect(winterShare(NaN)).toBe(0);
  });
});

describe('FOOTAGE_SEASONS', () => {
  it('names the flights by the seasons the map steps through', () => {
    expect(FOOTAGE_SEASONS).toEqual({ summer: 'Summer 2025', winter: 'Winter 2025/26' });
  });
});

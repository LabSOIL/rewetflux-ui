import { describe, expect, it } from 'vitest';
import { toLV95 } from './lv95';

const dms = (d, m, s) => d + m / 60 + s / 3600;

describe('toLV95', () => {
  it("gives swisstopo's worked example within a metre", () => {
    const [east, north] = toLV95(dms(8, 43, 49.79), dms(46, 2, 38.87));
    expect(Math.abs(east - 2700000)).toBeLessThan(1);
    expect(Math.abs(north - 1100000)).toBeLessThan(1);
  });

  it('keeps distances on the ground: a thousandth of a degree north is about 111 m', () => {
    const [, n0] = toLV95(7.5, 46.5);
    const [, n1] = toLV95(7.5, 46.501);
    expect(n1 - n0).toBeGreaterThan(110.5);
    expect(n1 - n0).toBeLessThan(111.5);
  });
});

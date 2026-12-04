import { describe, expect, it } from 'vitest';
import { nearestWithin } from './FieldHover';

describe('nearestWithin', () => {
  const targets = [
    { at: [100, 100], reach: 20 },
    { at: [130, 100], reach: 20 },
    { at: [300, 300], reach: 30 },
  ];

  it('takes the target whose reach takes in the tap, the nearest past its reach first', () => {
    expect(nearestWithin(targets, [112, 100])).toBe(0);
    expect(nearestWithin(targets, [120, 100])).toBe(1);
    expect(nearestWithin(targets, [300, 328])).toBe(2);
  });

  it('takes none for a tap beyond every reach', () => {
    expect(nearestWithin(targets, [200, 200])).toBe(-1);
    expect(nearestWithin([], [0, 0])).toBe(-1);
  });
});

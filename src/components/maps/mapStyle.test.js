import { describe, expect, it } from 'vitest';
import { scaleBar } from './mapStyle';

describe('scaleBar', () => {
  it('gives the scale bar a round length at or under its longest width, as the map labels it', () => {
    expect(scaleBar(0.5)).toEqual({ width: 200, label: '100 m' });
    expect(scaleBar(0.3)).toEqual({ width: 167, label: '50 m' });
    expect(scaleBar(10)).toEqual({ width: 200, label: '2 km' });
  });
});

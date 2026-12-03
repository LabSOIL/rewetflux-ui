import { describe, expect, it } from 'vitest';
import { COPY, listed } from './copy';
import { REDOX_DEPTHS } from './data';

describe('listed', () => {
  it('joins items with commas and a final "and"', () => {
    expect(listed([])).toBe('');
    expect(listed([7])).toBe('7');
    expect(listed([7, 9])).toBe('7 and 9');
    expect(listed([1, 2, 3])).toBe('1, 2 and 3');
  });
});

describe('measures text', () => {
  it('names the redox depths the data holds', () => {
    const redox = COPY.overlay.measures.find(m => m.name === 'Redox potential');
    expect(redox.detail).toBe(`Soil redox potential at ${listed(REDOX_DEPTHS)} cm depth.`);
  });
});

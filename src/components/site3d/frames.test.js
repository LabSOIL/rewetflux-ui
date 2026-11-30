import { describe, expect, it } from 'vitest';
import { frameDecision } from './frames';

describe('frameDecision', () => {
  it('draws nothing and stops when no source moved or asked', () => {
    expect(frameDecision({})).toEqual({ draw: false, again: false });
  });

  it('draws once for a request and does not ask for another frame', () => {
    expect(frameDecision({ requested: true })).toEqual({ draw: true, again: false });
  });

  it.each(['controls', 'flight', 'tilt', 'peel'])('keeps drawing while %s still moves', source => {
    expect(frameDecision({ [source]: true })).toEqual({ draw: true, again: true });
  });

  it('draws the frame where a cut changed, without another', () => {
    expect(frameDecision({ cut: true })).toEqual({ draw: true, again: false });
  });

  it('keeps a pending hover pick running without drawing', () => {
    expect(frameDecision({ hover: true })).toEqual({ draw: false, again: true });
  });
});

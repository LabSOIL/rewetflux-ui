import { describe, expect, it } from 'vitest';
import { DECIDE_PIXELS, TAP_MS, TAP_PIXELS, TWIST_START, isTap, startGesture, stepGesture, twoFingerMode } from './touch';

describe('isTap', () => {
  it('takes a short, still touch as a tap', () => {
    expect(isTap({ x: 100, y: 100, time: 0 }, { x: 103, y: 104, time: 120 })).toBe(true);
  });

  it('takes a touch that moved or was held as no tap', () => {
    expect(isTap({ x: 100, y: 100, time: 0 }, { x: 100 + TAP_PIXELS + 1, y: 100, time: 120 })).toBe(false);
    expect(isTap({ x: 100, y: 100, time: 0 }, { x: 100, y: 100, time: TAP_MS + 1 })).toBe(false);
  });
});

describe('twoFingerMode', () => {
  const sideBySide = [
    [100, 400],
    [250, 400],
  ];

  it('waits until a finger has moved far enough to tell', () => {
    expect(twoFingerMode(sideBySide, [[100, 400 - DECIDE_PIXELS / 2], [250, 400 - DECIDE_PIXELS / 2]])).toBeNull();
  });

  it('reads side-by-side fingers moving up together as a tilt', () => {
    expect(twoFingerMode(sideBySide, [[101, 380], [249, 382]])).toBe('tilt');
    expect(twoFingerMode(sideBySide, [[100, 420], [250, 425]])).toBe('tilt');
  });

  it('waits for the second finger, whose move arrives after the first', () => {
    expect(twoFingerMode(sideBySide, [[100, 383], [250, 400]])).toBeNull();
    expect(twoFingerMode(sideBySide, [[100, 383], [250, 383]])).toBe('tilt');
  });

  it('reads one finger moving far while the other stays as a pinch', () => {
    expect(twoFingerMode(sideBySide, [[100, 400 - 3 * DECIDE_PIXELS], [250, 400]])).toBe('pinch');
  });

  it('reads fingers spreading, turning or moving sideways as a pinch', () => {
    expect(twoFingerMode(sideBySide, [[80, 400], [270, 400]])).toBe('pinch');
    expect(twoFingerMode(sideBySide, [[100, 420], [250, 380]])).toBe('pinch');
    expect(twoFingerMode(sideBySide, [[130, 400], [280, 400]])).toBe('pinch');
  });

  it('reads fingers one above the other moving up as a pinch, a move of the ground', () => {
    expect(
      twoFingerMode(
        [
          [200, 300],
          [210, 500],
        ],
        [
          [200, 270],
          [210, 470],
        ],
      ),
    ).toBe('pinch');
  });
});

describe('stepGesture', () => {
  const start = [
    [100, 400],
    [300, 400],
  ];

  it('does nothing until the gesture is read', () => {
    const step = stepGesture(startGesture(start), [[101, 400], [301, 400]]);
    expect(step).toMatchObject({ scale: 1, twist: 0, tilt: 0 });
    expect(step.state.mode).toBeNull();
  });

  it('zooms by how far the fingers spread and moves with their centre', () => {
    const step = stepGesture(startGesture(start), [[50, 420], [350, 420]]);
    expect(step.state.mode).toBe('pinch');
    expect(step.scale).toBeCloseTo(1.5);
    expect(step.from).toEqual([200, 400]);
    expect(step.to).toEqual([200, 420]);
    expect(step.tilt).toBe(0);
  });

  it('turns only once the fingers have twisted past the start, then by each step', () => {
    const turnTo = angle => {
      const [cx, cy, r] = [200, 400, 160];
      return [
        [cx - r * Math.cos(angle), cy - r * Math.sin(angle)],
        [cx + r * Math.cos(angle), cy + r * Math.sin(angle)],
      ];
    };
    let state = startGesture(turnTo(0));
    const small = stepGesture(state, turnTo(TWIST_START / 2));
    expect(small.state.mode).toBe('pinch');
    expect(small.twist).toBe(0);
    state = small.state;
    const past = stepGesture(state, turnTo(TWIST_START * 1.5));
    expect(past.twist).toBeCloseTo(TWIST_START);
    const further = stepGesture(past.state, turnTo(TWIST_START * 1.5 + 0.1));
    // Clockwise on screen, y down, is a positive twist.
    expect(further.twist).toBeCloseTo(0.1);
    expect(further.scale).toBeCloseTo(1);
  });

  it('tilts by the centre moving up or down and nothing else', () => {
    const first = stepGesture(startGesture(start), [[100, 380], [300, 380]]);
    expect(first.state.mode).toBe('tilt');
    expect(first.tilt).toBe(-20);
    const next = stepGesture(first.state, [[90, 370], [310, 370]]);
    expect(next).toMatchObject({ scale: 1, twist: 0, tilt: -10 });
  });
});

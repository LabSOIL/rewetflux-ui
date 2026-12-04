import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PHONE_QUERY, isPhone, usePhone } from './phone';

// A media query list whose match the test sets, telling its listeners as a browser does.
function fakeScreen(matches) {
  const listeners = new Set();
  const list = {
    matches,
    media: PHONE_QUERY,
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
  };
  vi.stubGlobal('matchMedia', vi.fn(() => list));
  return {
    set(next) {
      list.matches = next;
      listeners.forEach(fn => fn({ matches: next }));
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('the phone layout', () => {
  it('asks for a narrow screen or a short touch screen', () => {
    const screen = fakeScreen(true);
    expect(isPhone()).toBe(true);
    expect(window.matchMedia).toHaveBeenCalledWith('(max-width: 640px), (max-height: 500px) and (pointer: coarse)');
    screen.set(false);
    expect(isPhone()).toBe(false);
  });

  it('follows the screen as it turns', async () => {
    const screen = fakeScreen(false);
    let seen;
    const Probe = () => {
      seen = usePhone();
      return null;
    };
    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(<Probe />));
    expect(seen).toBe(false);
    await act(async () => screen.set(true));
    expect(seen).toBe(true);
    await act(async () => root.unmount());
  });
});

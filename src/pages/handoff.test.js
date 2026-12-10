import { describe, expect, it } from 'vitest';
import { announceDrawn, announceFramed, landingTransform, whenDrawn, whenFramed } from './handoff';

describe('landingTransform', () => {
  it('carries the site box, in the element px, onto the site box on the map, scaled evenly', () => {
    const at = { left: 100, top: 200 };
    const site = { left: 60, top: 30, width: 120, height: 90 };
    const target = { left: 400, top: 50, width: 480, height: 360 };
    const [, x, y, scale] = landingTransform(at, site, target).match(/translate\((.+)px, (.+)px\) scale\((.+)\)/).map(Number);
    expect(scale).toBe(4);
    expect(at.left + x + site.left * scale).toBe(target.left);
    expect(at.top + y + site.top * scale).toBe(target.top);
  });
});

describe('the map telling the card where and when to land', () => {
  it('passes on the framed box and the drawn signal, and gives up after the timeout', async () => {
    const framed = whenFramed(1000);
    announceFramed({ left: 1, top: 2, width: 3, height: 4 });
    expect(await framed).toEqual({ left: 1, top: 2, width: 3, height: 4 });
    const drawn = whenDrawn(1000);
    announceDrawn({ left: 5, top: 6, width: 7, height: 8 });
    expect(await drawn).toEqual({ left: 5, top: 6, width: 7, height: 8 });
    expect(await whenDrawn(5)).toBe(null);
  });
});

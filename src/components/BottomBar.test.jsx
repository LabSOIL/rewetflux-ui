import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BottomBar, { stepSeason } from './BottomBar';
import { SelectionProvider } from '../contexts/SelectionContext';
import { RAIL_WIDTH } from '../theme';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Data with temperature values at 5 cm in winter 2025/26 and spring 2026, and nothing else.
const source = {
  getOptions: variable => (variable === 'temperature' ? [5] : []),
  getSeasonsWithData: variable => (variable === 'temperature' ? ['2025-winter', '2026-spring'] : []),
};

const TEAL = 'rgb(0, 157, 169)';
const LIGHT_TEAL = 'rgb(179, 243, 248)';

describe('BottomBar', () => {
  let container;
  let root;

  const render = async initial => {
    await act(async () => {
      root.render(
        <SelectionProvider source={source} initial={initial}>
          <BottomBar />
        </SelectionProvider>,
      );
    });
  };
  const labels = () => [...container.querySelectorAll('.MuiSlider-markLabel')].map(l => l.textContent);
  const marks = () => container.querySelectorAll('.MuiSlider-mark');

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('hides the track and colours the thumb teal, as the framework does', async () => {
    await render({ variable: 'co2', option: 'uncovered' });
    const track = container.querySelector('.MuiSlider-track');
    const thumb = container.querySelector('.MuiSlider-thumb');
    expect(getComputedStyle(track).display).toBe('none');
    expect(getComputedStyle(thumb).backgroundColor).toBe(TEAL);
  });

  it('starts ten pixels past the rail', async () => {
    await render({ variable: 'co2', option: 'uncovered' });
    expect(getComputedStyle(container.querySelector('.bottom-bar')).left).toBe(`${RAIL_WIDTH + 10}px`);
  });

  const thumb = () => container.querySelector('.bottom-bar input[type="range"]');
  const temperature = { variable: 'temperature', option: 5 };

  it('steps through the seasons in date order, each with its year, evenly spaced, whatever the data', async () => {
    await render(temperature);
    expect(labels()).toEqual(['Spring 2025', 'Summer 2025', 'Autumn 2025', 'Winter 2025/26', 'Spring 2026', 'Summer 2026', 'Autumn 2026', 'Winter 2026/27']);
    const left = [...marks()].map(m => parseFloat(m.style.left));
    expect(left).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map(i => expect.closeTo((i * 100) / 7, 5)));
  });

  it('draws the re-wetting as one vertical line across the rail, where it ended in mid November 2025', async () => {
    await render(temperature);
    const mark = container.querySelector('.rewetting-mark');
    expect(mark.textContent).toBe('Re-wetting Oct–Nov 2025');
    expect(parseFloat(mark.style.left)).toBeCloseTo(((2 + 1 / 3) * 100) / 7, 5);
    expect(mark.style.width).toBe('');
  });

  it('opens on the earliest season with a value and names it for assistive technology', async () => {
    await render(temperature);
    expect(thumb().getAttribute('aria-valuetext')).toBe('Winter 2025/26');
  });

  it('moves to the season picked', async () => {
    await render(temperature);
    await act(async () => {
      thumb().focus();
      thumb().dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    });
    expect(thumb().getAttribute('aria-valuetext')).toBe('Spring 2025, no data');
  });

  it('dims the seasons without a value of the variable shown', async () => {
    await render(temperature);
    const opacity = [...container.querySelectorAll('.MuiSlider-markLabel')].map(l => getComputedStyle(l).opacity);
    expect(opacity).toEqual(['0.45', '0.45', '0.45', '1', '1', '0.45', '0.45', '0.45']);
  });

  it('rings each stop teal where the variable has a value that season and grey where it has none', async () => {
    await render(temperature);
    const rings = [...container.querySelectorAll('.MuiSlider-mark')].map(m => getComputedStyle(m).borderColor);
    const [teal, grey] = [rings[3], rings[0]];
    expect(teal).not.toBe(grey);
    expect(rings).toEqual([grey, grey, grey, teal, teal, grey, grey, grey]);
    expect(container.querySelector('.season-key').textContent).toBe('Data for chosen variableData for other variables only');
  });

  it('shows the selected label light teal and bold', async () => {
    await render({ ...temperature, season: '2025-winter' });
    const selected = [...container.querySelectorAll('.MuiSlider-markLabel')].find(l => l.textContent === 'Winter 2025/26');
    expect(getComputedStyle(selected).color).toBe(LIGHT_TEAL);
    expect(getComputedStyle(selected).fontWeight).toBe('700');
  });

  it('draws the bar opaque', async () => {
    await render(temperature);
    const opacity = getComputedStyle(container.querySelector('.bottom-bar')).opacity;
    expect(opacity === '' || opacity === '1').toBe(true);
  });

  it('writes only the re-wetting mark, the key and the seasons on the bar', async () => {
    await render(temperature);
    expect(container.querySelector('.bottom-bar').textContent).toBe('Re-wetting Oct–Nov 2025' + 'Data for chosen variableData for other variables only' + ['Spring 2025', 'Summer 2025', 'Autumn 2025', 'Winter 2025/26', 'Spring 2026', 'Summer 2026', 'Autumn 2026', 'Winter 2026/27'].join(''));
  });
});

describe('stepSeason', () => {
  it('moves one season either way, held to the first and the last', () => {
    expect(stepSeason(3, 1)).toBe(4);
    expect(stepSeason(3, -1)).toBe(2);
    expect(stepSeason(0, -1)).toBe(0);
    expect(stepSeason(7, 1)).toBe(7);
  });
});

describe('BottomBar on a phone', () => {
  let container;
  let root;

  const render = async initial => {
    await act(async () => {
      root.render(
        <SelectionProvider source={source} initial={initial}>
          <BottomBar />
        </SelectionProvider>,
      );
    });
  };
  const current = () => container.querySelector('.season-current').textContent;
  const step = label => container.querySelector(`button[aria-label="${label}"]`);
  const tap = async el => act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));

  beforeEach(() => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('names only the current season, with no label at the stops', async () => {
    await render({ variable: 'temperature', option: 5 });
    expect(current()).toBe('Winter 2025/26');
    expect(container.querySelectorAll('.MuiSlider-markLabel')).toHaveLength(0);
    expect(container.querySelectorAll('.MuiSlider-mark')).toHaveLength(8);
  });

  it('steps a season either way, and says when one has no data', async () => {
    await render({ variable: 'temperature', option: 5 });
    await tap(step('Next season'));
    expect(current()).toBe('Spring 2026');
    await tap(step('Next season'));
    expect(current()).toBe('Summer 2026no data');
    await tap(step('Previous season'));
    expect(current()).toBe('Spring 2026');
  });

  it('stops at the first and last season', async () => {
    await render({ variable: 'temperature', option: 5, season: '2025-spring' });
    expect(step('Previous season').disabled).toBe(true);
    expect(step('Next season').disabled).toBe(false);
  });

  it('keeps the re-wetting line where it ended, its dates under the stops', async () => {
    await render({ variable: 'temperature', option: 5 });
    const at = ((2 + 1 / 3) * 100) / 7;
    expect(parseFloat(container.querySelector('.rewetting-mark').style.left)).toBeCloseTo(at, 5);
    const note = container.querySelector('.season-rewetting');
    expect(note.textContent).toBe('Re-wetting Oct–Nov 2025');
    expect(parseFloat(note.style.left)).toBeCloseTo(at, 5);
  });
});

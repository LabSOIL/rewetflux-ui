import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import BottomBar from './BottomBar';
import { SelectionProvider } from '../contexts/SelectionContext';
import { RAIL_WIDTH } from '../theme';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Data with temperature values at 5 cm in summer and autumn, and nothing else.
const source = {
  getOptions: variable => (variable === 'temperature' ? [5] : []),
  getSeasonsWithData: variable => (variable === 'temperature' ? ['summer', 'autumn'] : []),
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

  it('steps through the four seasons, evenly spaced, whatever the data', async () => {
    await render(temperature);
    expect(labels()).toEqual(['Winter', 'Spring', 'Summer', 'Autumn']);
    const left = [...marks()].map(m => parseFloat(m.style.left));
    expect(left).toEqual([0, 100 / 3, 200 / 3, 100].map(v => expect.closeTo(v, 5)));
  });

  it('opens on the first season with a value and names it for assistive technology', async () => {
    await render(temperature);
    expect(thumb().getAttribute('aria-valuetext')).toBe('Summer');
  });

  it('moves to the season picked', async () => {
    await render(temperature);
    await act(async () => {
      thumb().focus();
      thumb().dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    });
    expect(thumb().getAttribute('aria-valuetext')).toBe('Winter, no data');
  });

  it('dims the seasons without a value of the variable shown', async () => {
    await render(temperature);
    const opacity = [...container.querySelectorAll('.MuiSlider-markLabel')].map(l => getComputedStyle(l).opacity);
    expect(opacity).toEqual(['0.45', '0.45', '1', '1']);
  });

  it('shows the selected label light teal and bold', async () => {
    await render({ ...temperature, season: 'summer' });
    const selected = [...container.querySelectorAll('.MuiSlider-markLabel')].find(l => l.textContent === 'Summer');
    expect(getComputedStyle(selected).color).toBe(LIGHT_TEAL);
    expect(getComputedStyle(selected).fontWeight).toBe('700');
  });

  it('draws the bar opaque', async () => {
    await render(temperature);
    const opacity = getComputedStyle(container.querySelector('.bottom-bar')).opacity;
    expect(opacity === '' || opacity === '1').toBe(true);
  });

  it('writes no date beside the bar', async () => {
    await render(temperature);
    expect(container.querySelector('.bottom-bar').textContent).toBe('WinterSpringSummerAutumn');
  });
});

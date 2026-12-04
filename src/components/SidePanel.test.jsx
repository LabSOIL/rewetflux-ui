import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SidePanel from './SidePanel';
import { SelectionProvider, useSelection } from '../contexts/SelectionContext';
import { DEFAULT_LAYER_SPACING, ViewProvider, useView } from '../contexts/ViewContext';
import { CLOSE_MS } from '../utils/hoverPopup';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const Probe = () => {
  const { option } = useSelection();
  return <output data-testid="option">{String(option)}</output>;
};

// Data with values of every variable: redox at four depths, moisture at two.
const DEPTHS = {
  getOptions: variable => ({ redox: [35, 5, 25, 15], moisture: [60, 15] })[variable] ?? [],
  getSeasonsWithData: () => ['summer'],
};

describe('SidePanel depth layers', () => {
  let container;
  let root;

  const render = async initial => {
    await act(async () => {
      root.render(
        <SelectionProvider source={DEPTHS} initial={initial}>
          <SidePanel />
          <Probe />
        </SelectionProvider>,
      );
    });
  };
  const selected = () => container.querySelector('[data-testid="option"]').textContent;
  const gauge = () => container.querySelector('[aria-label="Depth below surface"]');
  const stops = () => [...container.querySelectorAll('[aria-label="Depth below surface"] [role="radio"]')];
  const click = async el => act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  const key = async (el, name) =>
    act(async () => el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true })));

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('shows redox depths as a gauge, shallow at the top, without a popup', async () => {
    await render({ variable: 'redox', option: 5 });
    expect(gauge().getAttribute('role')).toBe('radiogroup');
    expect(stops().map(s => s.textContent)).toEqual(['5 cm', '15 cm', '25 cm', '35 cm']);
    const surface = gauge().querySelector('.depth-surface');
    expect(surface.textContent).toBe('Surface');
    expect(surface.compareDocumentPosition(stops()[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(stops().map(s => s.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false', 'false']);
    const slot = container.querySelector('.depth-slot');
    expect(slot.classList.contains('depth-section')).toBe(true);
    expect(slot.previousElementSibling.classList.contains('top')).toBe(true);
    expect(slot.querySelector('.slot-label').textContent).toBe('Depth');
    expect(slot.querySelector('.slot-label').nextElementSibling).toBe(gauge());
    expect(container.querySelector('.popup')).toBeNull();
  });

  it('selects a depth by click and by arrow keys', async () => {
    await render({ variable: 'redox', option: 5 });
    await click(stops()[2]);
    expect(selected()).toBe('25');
    await key(gauge(), 'ArrowUp');
    expect(selected()).toBe('15');
    await key(gauge(), 'ArrowDown');
    await key(gauge(), 'ArrowDown');
    expect(selected()).toBe('35');
    await key(gauge(), 'ArrowDown');
    expect(selected()).toBe('35');
  });

  it('shows Uncovered and Covered buttons for a flux layer', async () => {
    await render({ variable: 'co2', option: 'uncovered' });
    expect(gauge()).toBeNull();
    const buttons = [...container.querySelectorAll('.setting-buttons button')];
    expect(buttons.map(b => b.textContent)).toEqual(['Uncovered', 'Covered']);
    expect(buttons[0].classList.contains('active')).toBe(true);
    const label = container.querySelector('.depth-slot .slot-label');
    expect(label.textContent).toBe('Chamber');
    expect(label.nextElementSibling).toBe(container.querySelector('.setting-buttons'));
    await click(buttons[1]);
    expect(selected()).toBe('covered');
    expect(container.querySelector('.popup')).toBeNull();
  });
});

describe('SidePanel 3D layers', () => {
  let container;
  let root;

  const View = () => (
    <>
      <output data-testid="spacing">{String(useView().layerSpacing)}</output>
      <output data-testid="layers">{String(useView().layers)}</output>
      <output data-testid="mode">{useView().mode}</output>
    </>
  );
  // An invented source: soil probes at depths, and a canopy flux by chamber setting at the surface.
  const SOURCE = {
    getOptions: variable => ({ redox: [35, 5, 25, 15], moisture: [60, 15], co2: ['uncovered', 'covered'] })[variable] ?? [],
    getSeasonsWithData: () => ['summer'],
  };
  const render = async (start3D, variable = 'moisture', option = 15) => {
    await act(async () => {
      root.render(
        <ViewProvider start3D={() => start3D}>
          <SelectionProvider source={SOURCE} initial={{ variable, option }}>
            <SidePanel />
            <View />
          </SelectionProvider>
        </ViewProvider>,
      );
    });
  };
  const layersButton = () => [...container.querySelectorAll('button')].find(b => b.textContent.includes('3D layers'));
  const spacing = () => container.querySelector('input[aria-label="Layer spacing"]');
  const press = async button => act(async () => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('offers the 3D layers as one button, with no separate cross-section button', async () => {
    await render(true);
    await press(layersButton());
    expect([...container.querySelectorAll('button')].some(b => b.textContent.includes('Cross-section'))).toBe(false);
  });

  it('turns the layers and the spacing slider on and off together without closing the scene', async () => {
    await render(true);
    expect(container.querySelector('[data-testid="layers"]').textContent).toBe('false');
    expect(spacing()).toBeNull();
    await press(layersButton());
    expect(container.querySelector('[data-testid="layers"]').textContent).toBe('true');
    expect(layersButton().getAttribute('aria-pressed')).toBe('true');
    expect(layersButton().nextElementSibling).toBe(spacing().closest('.spacing-section'));
    await press(layersButton());
    expect(container.querySelector('[data-testid="layers"]').textContent).toBe('false');
    expect(container.querySelector('[data-testid="mode"]').textContent).toBe('3d');
    expect(spacing()).toBeNull();
  });

  it('offers the 3D layers for a surface flux too, without the spacing, as it has no layers below', async () => {
    await render(true, 'co2', 'uncovered');
    await press(layersButton());
    expect(container.querySelector('[data-testid="layers"]').textContent).toBe('true');
    expect(spacing()).toBeNull();
  });

  it('keeps the 3D layers button and the layers on when another variable is chosen', async () => {
    vi.useFakeTimers();
    try {
      await render(true);
      await press(layersButton());
      const trigger = [...container.querySelectorAll('button')].find(b => b.textContent.includes('Variable'));
      await act(async () => {
        trigger.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      });
      const redox = [...container.querySelectorAll('.popup *')].find(el => el.children.length === 0 && el.textContent === 'Redox');
      await act(async () => redox.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    } finally {
      vi.useRealTimers();
    }
    expect(layersButton()).toBeDefined();
    expect(container.querySelector('[data-testid="layers"]').textContent).toBe('true');
    expect(container.querySelector('[data-testid="mode"]').textContent).toBe('3d');
  });

  it('sets the layer spacing from a vertical slider', async () => {
    await render(true);
    await press(layersButton());
    const slider = spacing();
    const section = slider.closest('.spacing-section');
    expect(slider.getAttribute('aria-orientation')).toBe('vertical');
    expect(section.textContent).toContain(`×${DEFAULT_LAYER_SPACING * 10}`);
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    await act(async () => {
      setValue.call(slider, '12');
      slider.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.querySelector('[data-testid="spacing"]').textContent).toBe('12');
    expect(section.textContent).toContain('×120');
  });
});

describe('SidePanel variable choices', () => {
  it('offers only the variables the data holds values of', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const soilOnly = {
      getOptions: variable => (['temperature', 'moisture'].includes(variable) ? [15, 60] : []),
      getSeasonsWithData: variable => (['temperature', 'moisture'].includes(variable) ? ['summer'] : []),
    };
    await act(async () => {
      root.render(
        <SelectionProvider source={soilOnly}>
          <SidePanel />
        </SelectionProvider>,
      );
    });
    const trigger = [...container.querySelectorAll('button')].find(b => b.textContent.includes('Variable'));
    await act(async () => trigger.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    const chips = [...container.querySelectorAll('.popup .MuiChip-root')].map(c => c.textContent);
    expect(chips).toEqual(['Temperature', 'Moisture']);
    act(() => root.unmount());
    container.remove();
  });
});

describe('SidePanel variable popup', () => {
  let container;
  let root;

  const VariableProbe = () => <output data-testid="variable">{String(useSelection().variable)}</output>;
  const trigger = () => [...container.querySelectorAll('button')].find(b => b.textContent.includes('Variable'));
  const popup = () => container.querySelector('.popup[aria-label="Variable"]');
  const info = () => container.querySelector('.info-popup');
  const pointer = (el, type, { kind = 'mouse', x = 0, y = 0 } = {}) =>
    act(() => {
      el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: kind, clientX: x, clientY: y }));
    });
  const over = (el, opts) => pointer(el, 'pointerover', opts);
  // React reads pointerleave from pointerout, with the element entered as relatedTarget.
  const out = (el, opts = {}) =>
    act(() => {
      const to = opts.to ?? document.body;
      el.dispatchEvent(new PointerEvent('pointerout', {
        bubbles: true, pointerType: opts.kind ?? 'mouse', clientX: opts.x ?? 0, clientY: opts.y ?? 0, relatedTarget: to,
      }));
    });
  const wait = ms => act(() => vi.advanceTimersByTime(ms));
  const click = el => act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));

  beforeEach(async () => {
    vi.useFakeTimers();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <SelectionProvider source={DEPTHS} initial={{ variable: 'redox', option: 5 }}>
          <SidePanel />
          <VariableProbe />
        </SelectionProvider>,
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  it('opens as soon as the mouse is on the button', async () => {
    await over(trigger());
    expect(popup()).not.toBeNull();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(trigger().classList.contains('active')).toBe(true);
  });

  it('stays open while the mouse strays off it for less than the grace period, and closes after', async () => {
    await over(trigger());
    await out(trigger(), { x: 20, y: 300 });
    await wait(CLOSE_MS - 50);
    await over(popup());
    await wait(CLOSE_MS * 2);
    expect(popup()).not.toBeNull();

    await out(popup());
    await wait(CLOSE_MS);
    expect(popup()).toBeNull();
  });

  it('keeps waiting while the mouse moves through the safe area towards the popup', async () => {
    await over(trigger());
    popup().getBoundingClientRect = () => ({ left: 100, right: 500, top: 10, bottom: 300 });
    await out(trigger(), { x: 40, y: 60 });
    for (let step = 1; step <= 4; step += 1) {
      await wait(CLOSE_MS - 50);
      await pointer(document, 'pointermove', { x: 40 + step * 12, y: 60 + step * 30 });
    }
    expect(popup()).not.toBeNull();
    await pointer(document, 'pointermove', { x: 10, y: 500 });
    await wait(CLOSE_MS);
    expect(popup()).toBeNull();
  });

  it('pins open on a click, even once hovered open, until clicked again', async () => {
    await over(trigger());
    await click(trigger());
    await out(trigger());
    await wait(CLOSE_MS * 2);
    expect(popup()).not.toBeNull();
    await click(trigger());
    expect(popup()).toBeNull();
  });

  it('opens on a tap and ignores touch as hover, closing on a press outside or Escape', async () => {
    await over(trigger(), { kind: 'touch' });
    expect(popup()).toBeNull();
    await click(trigger());
    expect(popup()).not.toBeNull();
    await out(trigger(), { kind: 'touch' });
    await wait(CLOSE_MS);
    expect(popup()).not.toBeNull();
    await pointer(popup(), 'pointerdown', { kind: 'touch' });
    expect(popup()).not.toBeNull();
    await pointer(document.body, 'pointerdown', { kind: 'touch' });
    expect(popup()).toBeNull();

    await click(trigger());
    await act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(popup()).toBeNull();
  });

  it('selects a variable from the hovered popup and closes it', async () => {
    await over(trigger());
    const chip = [...popup().querySelectorAll('.MuiChip-root')].find(c => c.textContent !== 'Redox');
    await click(chip);
    expect(container.querySelector('[data-testid="variable"]').textContent).not.toBe('redox');
    expect(popup()).toBeNull();
  });

  it('shows one popup at a time with Info', async () => {
    const infoButton = [...container.querySelectorAll('button')].find(b => b.textContent.includes('Info'));
    await click(infoButton);
    expect(info()).not.toBeNull();
    await over(trigger());
    expect(info()).toBeNull();
    expect(popup()).not.toBeNull();
    await click(infoButton);
    expect(popup()).toBeNull();
    expect(info()).not.toBeNull();
  });
});

describe('SidePanel on a phone', () => {
  let container;
  let root;

  // An invented source: probes at three depths, and a flux by chamber setting at the surface.
  const SOURCE = {
    getOptions: variable => ({ redox: [30, 10, 20], co2: ['uncovered', 'covered'] })[variable] ?? [],
    getSeasonsWithData: () => ['summer'],
  };
  const Probe = () => {
    const { variable, option } = useSelection();
    const view = useView();
    return (
      <output data-testid="state">
        {`${variable} ${option} ${view.layers} ${view.layerSpacing}`}
      </output>
    );
  };
  const render = async (variable, option) => {
    await act(async () => {
      root.render(
        <ViewProvider start3D={() => true}>
          <SelectionProvider source={SOURCE} initial={{ variable, option }}>
            <SidePanel />
            <Probe />
          </SelectionProvider>
        </ViewProvider>,
      );
    });
  };
  const state = () => container.querySelector('[data-testid="state"]').textContent;
  const button = name => [...container.querySelectorAll('.top-bar-button')].find(b => b.querySelector('.top-bar-name').textContent === name);
  const chip = label => [...container.querySelectorAll('.MuiChip-root')].find(c => c.textContent === label);
  const tap = async el =>
    act(async () => {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  const sheet = () => container.querySelector('.top-bar .popup');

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

  it('takes the rail as a top bar, each button naming its setting', async () => {
    await render('redox', 20);
    expect(container.querySelector('.side-panel')).toBeNull();
    expect([...container.querySelectorAll('.top-bar-button')].map(b => b.textContent)).toEqual([
      'VariableRedox',
      '3D layersOff',
      'Depth20 cm',
      'Info',
    ]);
  });

  it('opens the variables on a tap, chooses one and closes them', async () => {
    await render('redox', 20);
    await tap(button('Variable'));
    expect(sheet().getAttribute('aria-label')).toBe('Variable');
    await tap(chip('CO₂ flux'));
    expect(state()).toMatch(/^co2 uncovered/);
    expect(sheet()).toBeNull();
    expect(button('Chamber').querySelector('.top-bar-value').textContent).toBe('Uncovered');
  });

  it('chooses a depth from its sheet', async () => {
    await render('redox', 20);
    await tap(button('Depth'));
    expect([...sheet().querySelectorAll('.MuiChip-root')].map(c => c.textContent)).toEqual(['10 cm', '20 cm', '30 cm']);
    await tap(chip('30 cm'));
    expect(state()).toMatch(/^redox 30 /);
    expect(sheet()).toBeNull();
  });

  it('holds the layer spacing in the depth sheet while the 3D layers show', async () => {
    await render('redox', 20);
    await tap(button('Depth'));
    expect(sheet().querySelector('input[aria-label="Layer spacing"]')).toBeNull();
    await tap(button('3D layers'));
    expect(state()).toMatch(/ true /);
    await tap(button('Depth'));
    expect(sheet().querySelector('input[aria-label="Layer spacing"]')).not.toBeNull();
  });

  it('shows one sheet at a time, and a tap beside it closes it', async () => {
    await render('co2', 'uncovered');
    await tap(button('Info'));
    expect(sheet().getAttribute('aria-label')).toBe('About RewetFlux');
    await tap(button('Variable'));
    expect(container.querySelectorAll('.top-bar .popup')).toHaveLength(1);
    expect(sheet().getAttribute('aria-label')).toBe('Variable');
    await tap(container.querySelector('.top-bar-scrim'));
    expect(sheet()).toBeNull();
    expect(container.querySelector('.top-bar-scrim')).toBeNull();
  });
});

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProjectOverlay from './ProjectOverlay';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// A screen that takes the phone layout or not, as the test says.
const screen = phone => vi.stubGlobal('matchMedia', query => ({ matches: phone && query.includes('max-width: 640px'), media: query }));

async function open() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () =>
    root.render(
      <MemoryRouter>
        <ProjectOverlay from={null} onClose={() => {}} />
      </MemoryRouter>,
    ),
  );
  const body = container.querySelector('.landing-overlay-body');
  return {
    body,
    close: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('the project overlay', () => {
  it('sizes the description to fit the card on a wide screen', async () => {
    screen(false);
    const { body, close } = await open();
    expect(body.style.fontSize).not.toBe('');
    close();
  });

  it('leaves the description at the stylesheet size on a phone, where it scrolls', async () => {
    screen(true);
    const { body, close } = await open();
    expect(body.style.fontSize).toBe('');
    close();
  });
});

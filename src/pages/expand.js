import { landingTransform, whenDrawn, whenFramed } from './handoff';

/** The timing of a card growing into the page: quick out of the start, settling at the end. */
export const EXPAND = { duration: 300, easing: 'cubic-bezier(0.2, 0, 0, 1)' };

/**
 * The timing of the fade that stands in for movement when the visitor asks for reduced motion:
 * the change still shows, without anything moving.
 */
export const FADE = { duration: 150, easing: 'ease-out' };

/** Whether the visitor has asked for reduced motion. */
export const prefersReducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** Whether the browser can animate the element at all. */
export const animates = element => typeof element?.animate === 'function';

/**
 * The transform that draws an element whose box is `to` over the box `from` instead, with the
 * transform origin at its top left corner.
 */
export function boxTransform(from, to) {
  const dx = from.left - to.left;
  const dy = from.top - to.top;
  return `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})`;
}

// The card's flight onto the site on the map, and its fade into the map once that has drawn, in ms.
export const LANDING = { duration: 650, easing: 'cubic-bezier(0.3, 0, 0, 1)' };
const LANDED_FADE = 450;
// How long the card waits on the map to frame the site, and then to draw, before it fades anyway.
const FRAME_WAIT = 3000;
const DRAW_WAIT = 6000;

/**
 * Opens the map from the card that previews it: `open()` puts the map page under a copy of the card,
 * the copy flies from where the card sits to where the map frames the site, carrying the site in the
 * preview (`site`, its box in the card's own px) onto the site on the map at an even scale, and fades
 * into the map once the map has drawn there, following the site if the map moved it meanwhile.
 * Without a box for the site, or for a visitor who asks for reduced motion, the copy fades into the
 * map where it sits. The copy lives on the body, outside React, so it outlasts the page that drew the card.
 */
export function flyIntoMap(card, site, open) {
  // The card's untransformed size, and its scale now (it grows under the pointer): the copy starts
  // at that scale, so it covers the card exactly.
  const box = card.getBoundingClientRect();
  const scale = box.width / card.offsetWidth || 1;
  const at = { left: box.left, top: box.top };
  const start = `translate(0px, 0px) scale(${scale})`;
  const copy = card.cloneNode(true);
  copy.classList.add('landing-expander');
  copy.setAttribute('aria-hidden', 'true');
  Object.assign(copy.style, {
    position: 'fixed',
    left: `${at.left}px`,
    top: `${at.top}px`,
    width: `${card.offsetWidth}px`,
    height: `${card.offsetHeight}px`,
    margin: '0',
    transform: start,
    transformOrigin: '0 0',
    transition: 'none',
    zIndex: '3000',
  });
  document.body.appendChild(copy);
  // Listening before the map page mounts, so neither signal goes unheard.
  const framed = whenFramed(FRAME_WAIT);
  const drawn = framed.then(() => whenDrawn(DRAW_WAIT));
  open();
  const flies = Boolean(site) && !prefersReducedMotion();
  framed
    .then(target => {
      if (target && flies) copy.animate([{ transform: start }, { transform: landingTransform(at, site, target) }], { ...LANDING, fill: 'forwards' });
      return drawn.then(final => {
        // Where the map moved the site after framing it, the copy follows it as it fades.
        const follow = final && flies ? { transform: [landingTransform(at, site, target ?? final), landingTransform(at, site, final)] } : {};
        return copy.animate({ opacity: [1, 0], ...follow }, { duration: LANDED_FADE, easing: 'ease-in-out', fill: 'forwards' }).finished;
      });
    })
    .finally(() => copy.remove());
}

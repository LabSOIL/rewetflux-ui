import { useSyncExternalStore } from 'react';

/**
 * The screens the phone layout is for: narrower than 640 px, or a touch screen held sideways
 * (under 500 px tall). The stylesheets repeat it as `@media (max-width: 640px), (max-height: 500px)
 * and (pointer: coarse)`; a desktop window keeps the desktop layout.
 */
export const PHONE_QUERY = '(max-width: 640px), (max-height: 500px) and (pointer: coarse)';

const query = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(PHONE_QUERY) : null);

const subscribe = onChange => {
  const list = query();
  list?.addEventListener?.('change', onChange);
  return () => list?.removeEventListener?.('change', onChange);
};

/** Whether the screen takes the phone layout now. */
export const isPhone = () => Boolean(query()?.matches);

/** Whether the screen takes the phone layout, following it as the window turns or resizes. */
export function usePhone() {
  return useSyncExternalStore(subscribe, isPhone, () => false);
}

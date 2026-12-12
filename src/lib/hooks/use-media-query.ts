import { useCallback, useSyncExternalStore } from 'react';

/**
 * Tracks a CSS media query. The server snapshot is `false`, so the first client
 * render matches the SSR markup and the real value arrives right after
 * hydration.
 *
 * Write breakpoints in `rem`, like Tailwind does (`md` is `48rem`): in media
 * queries `rem` follows the browser's default font size, so a `px` query drifts
 * from the CSS classes when the user enlarges the text.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);

      mql.addEventListener('change', onChange);

      return (): void => mql.removeEventListener('change', onChange);
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    (): boolean => window.matchMedia(query).matches,
    (): boolean => false,
  );
}

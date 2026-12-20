import { useCallback, useSyncExternalStore } from 'react';

// Whether a CSS media query matches, updating when it changes.
export const useMediaQuery = (query) => {
    const subscribe = useCallback(
        (callback) => {
            const list = window.matchMedia?.(query);
            list?.addEventListener('change', callback);
            return () => list?.removeEventListener('change', callback);
        },
        [query]
    );
    return useSyncExternalStore(subscribe, () => Boolean(window.matchMedia?.(query).matches));
};

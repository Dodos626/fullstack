import { useEffect } from 'react';

// Keeps the screen on while `active`. The browser drops the lock when the tab is
// hidden, so it is requested again when the page becomes visible.
export const useWakeLock = (active) => {
    useEffect(() => {
        if (!active || typeof navigator === 'undefined' || !navigator.wakeLock) {
            return undefined;
        }

        let lock = null;
        let disposed = false;

        const acquire = async () => {
            if (document.visibilityState !== 'visible' || (lock && !lock.released)) {
                return;
            }
            try {
                const next = await navigator.wakeLock.request('screen');
                if (disposed) {
                    next.release().catch(() => {});
                } else {
                    lock = next;
                }
            } catch {
                // Denied (battery saver, permissions policy): nothing to do.
            }
        };

        acquire();
        document.addEventListener('visibilitychange', acquire);

        return () => {
            disposed = true;
            document.removeEventListener('visibilitychange', acquire);
            lock?.release().catch(() => {});
        };
    }, [active]);
};

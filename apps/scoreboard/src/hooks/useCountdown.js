import { useEffect, useState } from 'react';

// Counts down to `endsAt`, corrected by the server clock offset when provided.
export const useCountdown = (endsAt, serverTime) => {
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        if (!endsAt) {
            return undefined;
        }
        const offset = serverTime ? new Date(serverTime).getTime() - Date.now() : 0;
        const tick = () => setNow(Date.now() + offset);
        const timer = setInterval(tick, 1000);
        return () => clearInterval(timer);
    }, [endsAt, serverTime]);

    if (!endsAt) {
        return null;
    }

    const remaining = Math.max(0, new Date(endsAt).getTime() - now);
    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);

    return {
        remaining,
        expired: remaining === 0,
        text: `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
    };
};

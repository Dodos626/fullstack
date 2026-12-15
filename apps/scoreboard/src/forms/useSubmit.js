import { useState } from 'react';

export const useSubmit = (fn) => {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const run = async (...args) => {
        setBusy(true);
        setError(null);
        try {
            return await fn(...args);
        } catch (caught) {
            setError(caught);
            return undefined;
        } finally {
            setBusy(false);
        }
    };

    return { busy, error, run, setError };
};

import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

// Keeps a piece of page state (tab, page number, filter) in the URL, so going back
// to the page restores it. Updates replace the history entry instead of adding one.
export const useSearchParam = (name, fallback = '') => {
    const [params, setParams] = useSearchParams();
    const value = params.get(name) ?? fallback;

    const set = useCallback(
        (next) =>
            setParams(
                (current) => {
                    const copy = new URLSearchParams(current);
                    if (next === fallback || next === null || next === undefined || next === '') {
                        copy.delete(name);
                    } else {
                        copy.set(name, String(next));
                    }
                    return copy;
                },
                { replace: true }
            ),
        [name, fallback, setParams]
    );

    return [value, set];
};

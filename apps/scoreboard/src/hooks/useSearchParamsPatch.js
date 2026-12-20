import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

// Changes several URL search params at once, replacing the history entry:
// patch({ tab: 'games', page: null }) sets tab and removes page ('', null, undefined remove).
export const useSearchParamsPatch = () => {
    const [params, setParams] = useSearchParams();

    const patch = useCallback(
        (changes) =>
            setParams(
                (current) => {
                    const copy = new URLSearchParams(current);
                    for (const [name, value] of Object.entries(changes)) {
                        if (value === null || value === undefined || value === '') {
                            copy.delete(name);
                        } else {
                            copy.set(name, String(value));
                        }
                    }
                    return copy;
                },
                { replace: true }
            ),
        [setParams]
    );

    return [params, patch];
};

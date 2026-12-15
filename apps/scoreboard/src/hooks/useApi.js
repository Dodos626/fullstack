import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';

// Fetches a GET endpoint, optionally polling. `path` null skips the request.
export const useApi = (path, params, { interval } = {}) => {
    const [state, setState] = useState({ data: null, error: null, loading: Boolean(path) });
    const key = path ? `${path}?${JSON.stringify(params || {})}` : null;
    const latest = useRef(key);
    const [version, setVersion] = useState(0);

    useEffect(() => {
        latest.current = key;

        if (!key) {
            return undefined;
        }

        let cancelled = false;
        const load = async (background) => {
            if (!background) {
                setState((current) => ({ ...current, loading: true, error: null }));
            }

            try {
                const data = await api.get(path, params);
                if (!cancelled && latest.current === key) {
                    setState({ data, error: null, loading: false });
                }
            } catch (error) {
                if (!cancelled && latest.current === key) {
                    setState((current) => ({
                        data: background ? current.data : null,
                        error: background ? current.error : error,
                        loading: false,
                    }));
                }
            }
        };

        load(false);
        const timer = interval
            ? setInterval(() => {
                  if (document.visibilityState === 'visible') {
                      load(true);
                  }
              }, interval)
            : null;

        return () => {
            cancelled = true;
            if (timer) {
                clearInterval(timer);
            }
        };
        // params are represented by key
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, interval, version]);

    const reload = useCallback(() => setVersion((value) => value + 1), []);

    return { ...state, reload, setData: (data) => setState((current) => ({ ...current, data })) };
};

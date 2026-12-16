import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api, getDataVersion, subscribeData } from '../api/client';

// Fetches a GET endpoint, optionally polling. `path` null skips the request.
// After any successful change (api.post/put/patch/delete) it reloads in the background,
// keeping the current data on screen.
export const useApi = (path, params, { interval } = {}) => {
    const [state, setState] = useState({ data: null, error: null, loading: Boolean(path) });
    const key = path ? `${path}?${JSON.stringify(params || {})}` : null;
    const latest = useRef(key);
    const loaded = useRef(null);
    const [version, setVersion] = useState(0);
    const dataVersion = useSyncExternalStore(subscribeData, getDataVersion);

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
                    loaded.current = key;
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

        load(loaded.current === key);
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
    }, [key, interval, version, dataVersion]);

    const reload = useCallback(() => setVersion((value) => value + 1), []);

    return { ...state, reload, setData: (data) => setState((current) => ({ ...current, data })) };
};

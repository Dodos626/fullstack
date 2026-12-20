import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { api, getDataVersion, subscribeData } from '../api/client';

// Fetches a GET endpoint, optionally polling. `path` null skips the request.
// After any successful change (api.post/put/patch/delete) it reloads in the background,
// keeping the current data on screen. Data is only returned for the current key, so a
// new URL never shows the previous one's data.
export const useApi = (path, params, { interval } = {}) => {
    const key = path ? `${path}?${JSON.stringify(params || {})}` : null;
    const [state, setState] = useState({ key: null, data: null, error: null, loading: false });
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
                setState((current) =>
                    current.key === key
                        ? { ...current, loading: true, error: null }
                        : { key, data: null, error: null, loading: true }
                );
            }

            try {
                const data = await api.get(path, params);
                if (!cancelled && latest.current === key) {
                    loaded.current = key;
                    setState({ key, data, error: null, loading: false });
                }
            } catch (error) {
                if (!cancelled && latest.current === key) {
                    setState((current) => {
                        const own = current.key === key;
                        return {
                            key,
                            data: background && own ? current.data : null,
                            error: background && own ? current.error : error,
                            loading: false,
                        };
                    });
                }
            }
        };

        load(loaded.current === key);

        const visible = () => document.visibilityState === 'visible';
        const timer = interval ? setInterval(() => visible() && load(true), interval) : null;
        const onVisible = () => visible() && load(true);
        if (interval) {
            document.addEventListener('visibilitychange', onVisible);
        }

        return () => {
            cancelled = true;
            if (timer) {
                clearInterval(timer);
                document.removeEventListener('visibilitychange', onVisible);
            }
        };
        // params are represented by key
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, interval, version, dataVersion]);

    const reload = useCallback(() => setVersion((value) => value + 1), []);
    const setData = useCallback(
        (data) => setState((current) => ({ ...current, key: latest.current, data })),
        []
    );

    const own = key !== null && state.key === key;
    const data = own ? state.data : null;
    const error = own ? state.error : null;
    const loading = key ? !own || state.loading : false;

    return useMemo(
        () => ({ data, error, loading, reload, setData }),
        [data, error, loading, reload, setData]
    );
};

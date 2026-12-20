const API_BASE = (import.meta.env.VITE_API_URL || 'http://lvh.me:5050/api').replace(/\/$/, '');

// A public calendar file for a tournament (plain link, no login needed).
export const calendarUrl = (tournamentId) =>
    `${API_BASE}/scoreboard/tournaments/${tournamentId}/calendar.ics`;

let accessToken = null;
let refreshPromise = null;

export class ApiError extends Error {
    constructor(message, status) {
        super(message);
        this.status = status;
    }
}

const setAccessToken = (token) => {
    accessToken = token || null;
};

const rawRequest = async (path, { method = 'GET', body, auth = true, headers: extra } = {}) => {
    const headers = { 'X-App-Name': 'scoreboard', ...extra };

    if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
    }

    if (auth && accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
    }

    const response = await fetch(`${API_BASE}${path}`, {
        method,
        headers,
        credentials: 'include',
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok || payload.success === false) {
        throw new ApiError(
            payload.message || response.statusText || 'Request failed',
            response.status
        );
    }

    return payload.data;
};

const requestRefresh = () => {
    if (!refreshPromise) {
        refreshPromise = rawRequest('/auth/refresh', { method: 'POST', auth: false }).finally(
            () => {
                refreshPromise = null;
            }
        );
    }

    return refreshPromise;
};

let onSessionLost = () => {};
const setSessionLostHandler = (handler) => {
    onSessionLost = handler;
};

const request = async (path, options = {}) => {
    try {
        return await rawRequest(path, options);
    } catch (error) {
        if (error.status !== 401 || !accessToken || path.startsWith('/auth/')) {
            throw error;
        }

        try {
            const session = await requestRefresh();
            setAccessToken(session.accessToken);
            return await rawRequest(path, options);
        } catch {
            setAccessToken(null);
            onSessionLost();
            throw error;
        }
    }
};

// Bumped after every successful change, so open screens refresh their data in the
// background (see useApi). Lets global actions like "Record game" work from any page.
let dataVersion = 0;
const dataListeners = new Set();

export const getDataVersion = () => dataVersion;

export const subscribeData = (listener) => {
    dataListeners.add(listener);
    return () => dataListeners.delete(listener);
};

const dataChanged = () => {
    dataVersion += 1;
    dataListeners.forEach((listener) => listener());
};

// Also used when the session changes, so screens reload with the right permissions.
export const bumpData = dataChanged;

const mutate = async (promise) => {
    const result = await promise;
    if (!result?.queued) {
        dataChanged();
    }
    // A saved result announces the badges it earned (see BadgeCelebration).
    if (result?.newBadges?.length) {
        window.dispatchEvent(new CustomEvent('scoreboard:badges', { detail: result.newBadges }));
    }
    return result;
};

const qs = (params = {}) => {
    const search = new URLSearchParams();

    for (const [key, value] of Object.entries(params || {})) {
        if (value !== undefined && value !== null && value !== '') {
            search.set(key, value);
        }
    }

    const text = search.toString();
    return text ? `?${text}` : '';
};

// Offline outbox: game saves that fail because the network is down are kept in
// localStorage and sent again later, in order.
const OUTBOX_KEY = 'scoreboard.outbox';
const FAILED_KEY = 'scoreboard.outbox.failed';
const QUEUEABLE = ['/scoreboard/games'];
const outboxListeners = new Set();
const failureListeners = new Set();
let outboxCache = null;
let failuresCache = null;
let flushing = null;
let outboxUser = null;

// Queued saves belong to the signed-in user; AuthContext keeps this current.
export const setOutboxUser = (userId) => {
    outboxUser = userId ?? null;
};

const readList = (key) => {
    try {
        const value = JSON.parse(window.localStorage.getItem(key) || '[]');
        return Array.isArray(value) ? value : [];
    } catch {
        return [];
    }
};

const writeList = (key, list) => {
    try {
        window.localStorage.setItem(key, JSON.stringify(list));
    } catch {
        // Storage full or unavailable: the item stays only in memory.
    }
};

export const getOutbox = () => {
    if (!outboxCache) {
        outboxCache = readList(OUTBOX_KEY);
    }
    return outboxCache;
};

const setOutbox = (list) => {
    outboxCache = list;
    writeList(OUTBOX_KEY, list);
    outboxListeners.forEach((listener) => listener(list));
};

export const subscribeOutbox = (listener) => {
    outboxListeners.add(listener);
    return () => outboxListeners.delete(listener);
};

export const getOutboxFailures = () => {
    if (!failuresCache) {
        failuresCache = readList(FAILED_KEY);
    }
    return failuresCache;
};

const setOutboxFailures = (list) => {
    failuresCache = list;
    writeList(FAILED_KEY, list);
    failureListeners.forEach((listener) => listener(list));
};

export const clearOutboxFailures = () => setOutboxFailures([]);

export const subscribeOutboxFailures = (listener) => {
    failureListeners.add(listener);
    return () => failureListeners.delete(listener);
};

// A fetch that never reached the server rejects with a TypeError.
const isNetworkError = (error) => error instanceof TypeError && error.status === undefined;

const newKey = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const post = async (path, body) => {
    // Queueable saves carry an idempotency key from the first try, so a replay of a request
    // that did reach the server returns the saved game instead of recording it again.
    const key = QUEUEABLE.includes(path) ? newKey() : null;
    try {
        return await request(path, {
            method: 'POST',
            body,
            ...(key ? { headers: { 'Idempotency-Key': key } } : {}),
        });
    } catch (error) {
        if (!key || !isNetworkError(error)) {
            throw error;
        }
        const item = {
            id: key,
            path,
            body,
            userId: outboxUser,
            queuedAt: new Date().toISOString(),
        };
        setOutbox([...getOutbox(), item]);
        return { queued: true, outboxId: item.id };
    }
};

const fail = (item, status, error) =>
    setOutboxFailures([
        ...getOutboxFailures(),
        { ...item, status, error, failedAt: new Date().toISOString() },
    ]);

// A request that failed with a network error may still have reached the server, so
// replays send the same Idempotency-Key as the first try; the server returns the game it
// already saved for that key.
const sendQueued = async () => {
    // Other tabs share the stored outbox; reread it inside the lock.
    outboxCache = null;
    let sent = 0;
    for (const item of [...getOutbox()]) {
        if (!outboxUser) {
            break;
        }
        if (item.userId && item.userId !== outboxUser) {
            fail(item, 403, 'Saved offline by another account; sign in as that user to send it.');
            setOutbox(getOutbox().filter((entry) => entry.id !== item.id));
            continue;
        }
        try {
            await request(item.path, {
                method: 'POST',
                body: item.body,
                headers: { 'Idempotency-Key': item.id },
            });
            sent += 1;
        } catch (error) {
            const status = error.status;
            const rejected = status >= 400 && status < 500 && status !== 401;
            if (!rejected) {
                break;
            }
            fail(item, status, error.message);
        }
        setOutbox(getOutbox().filter((entry) => entry.id !== item.id));
    }
    if (sent) {
        dataChanged();
    }
    return { sent, remaining: getOutbox().length };
};

// Sends queued posts in order, one tab at a time. Stops at the first network failure
// (still offline) or auth failure (not signed in yet); moves items the server rejects
// with another 4xx (including 403), and items queued by another account, to the failures.
export const flushOutbox = () => {
    if (flushing) {
        return flushing;
    }

    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    flushing = (locks ? locks.request('scoreboard-outbox', sendQueued) : sendQueued()).finally(
        () => {
            flushing = null;
        }
    );

    return flushing;
};

if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
        flushOutbox();
    });
    window.addEventListener('storage', (event) => {
        if (event.key === OUTBOX_KEY) {
            outboxCache = null;
            outboxListeners.forEach((listener) => listener(getOutbox()));
        }
        if (event.key === FAILED_KEY) {
            failuresCache = null;
            failureListeners.forEach((listener) => listener(getOutboxFailures()));
        }
    });
}

export const api = {
    get: (path, params) => request(`${path}${qs(params)}`),
    post: (path, body) => mutate(post(path, body ?? {})),
    put: (path, body) => mutate(request(path, { method: 'PUT', body })),
    patch: (path, body) => mutate(request(path, { method: 'PATCH', body })),
    delete: (path, body) => mutate(request(path, { method: 'DELETE', body })),
};

export { requestRefresh, setAccessToken, setSessionLostHandler, rawRequest };

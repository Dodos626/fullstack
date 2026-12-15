const API_BASE = (import.meta.env.VITE_API_URL || 'http://lvh.me:5050/api').replace(/\/$/, '');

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

const rawRequest = async (path, { method = 'GET', body, auth = true } = {}) => {
    const headers = { 'X-App-Name': 'scoreboard' };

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

export const api = {
    get: (path, params) => request(`${path}${qs(params)}`),
    post: (path, body) => request(path, { method: 'POST', body: body ?? {} }),
    put: (path, body) => request(path, { method: 'PUT', body }),
    patch: (path, body) => request(path, { method: 'PATCH', body }),
    delete: (path) => request(path, { method: 'DELETE' }),
};

export { requestRefresh, setAccessToken, setSessionLostHandler, rawRequest };

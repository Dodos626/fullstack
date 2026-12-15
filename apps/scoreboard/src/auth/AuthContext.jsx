import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
    api,
    rawRequest,
    requestRefresh,
    setAccessToken,
    setSessionLostHandler,
} from '../api/client';

const AuthContext = createContext(null);

const loadMe = () => api.get('/scoreboard/me');

export const AuthProvider = ({ children }) => {
    const [session, setSession] = useState({ loading: true, me: null });

    const applyToken = useCallback(async (token) => {
        setAccessToken(token);
        const me = token ? await loadMe() : null;
        setSession({ loading: false, me: me?.user ? me : null });
    }, []);

    useEffect(() => {
        setSessionLostHandler(() => setSession({ loading: false, me: null }));
        requestRefresh()
            .then((result) => applyToken(result.accessToken))
            .catch(() => applyToken(null));
    }, [applyToken]);

    const login = useCallback(
        async (identifier, password) => {
            const result = await rawRequest('/auth/login', {
                method: 'POST',
                body: { identifier, password },
                auth: false,
            });
            await applyToken(result.accessToken);
        },
        [applyToken]
    );

    const logout = useCallback(async () => {
        try {
            await rawRequest('/auth/logout', { method: 'POST', auth: false });
        } finally {
            await applyToken(null);
        }
    }, [applyToken]);

    const value = useMemo(
        () => ({
            loading: session.loading,
            me: session.me,
            isLoggedIn: Boolean(session.me),
            canEdit: Boolean(session.me?.canEdit),
            isAdmin: Boolean(session.me?.isAdmin),
            login,
            logout,
        }),
        [session, login, logout]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);

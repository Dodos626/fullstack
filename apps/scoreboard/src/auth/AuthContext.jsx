import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    api,
    bumpData,
    rawRequest,
    requestRefresh,
    setAccessToken,
    setSessionLostHandler,
} from '../api/client';

const AuthContext = createContext(null);

const loadMe = () => api.get('/scoreboard/me');

export const AuthProvider = ({ children }) => {
    const [session, setSession] = useState({ loading: true, me: null });
    const hadToken = useRef(false);

    const applyToken = useCallback(async (token) => {
        // Screens that loaded before the session settled (or under the previous user)
        // refetch with the current permissions. A visitor staying a visitor needs nothing.
        const changed = Boolean(token) || hadToken.current;
        hadToken.current = Boolean(token);
        setAccessToken(token);
        const me = token ? await loadMe() : null;
        setSession({ loading: false, me: me?.user ? me : null });
        if (changed) {
            bumpData();
        }
    }, []);

    useEffect(() => {
        setSessionLostHandler(() => {
            hadToken.current = false;
            setSession({ loading: false, me: null });
            bumpData();
        });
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

    const value = useMemo(() => {
        const isAdmin = Boolean(session.me?.isAdmin);
        const userId = session.me?.user?.id;
        return {
            loading: session.loading,
            me: session.me,
            isLoggedIn: Boolean(session.me),
            // Members record games and run tournaments; admins manage everything.
            canEdit: Boolean(session.me?.canEdit),
            isAdmin,
            // Whether the user may change or delete a game, tournament or player:
            // admins always, members only what they created.
            canManage: (entity) => isAdmin || Boolean(userId && entity?.createdById === userId),
            login,
            logout,
        };
    }, [session, login, logout]);

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);

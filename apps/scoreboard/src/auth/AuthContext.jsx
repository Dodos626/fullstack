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
    setOutboxUser,
    setSessionLostHandler,
} from '../api/client';

const AuthContext = createContext(null);

const loadMe = () => api.get('/scoreboard/me');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Loads the signed-in user. Only a rejected token (401/403) ends the session (null);
// network errors retry while `current()` says this sign-in still counts.
const loadMeKeepingSession = async (current, onRetry) => {
    for (let attempt = 0; ; attempt += 1) {
        try {
            return await loadMe();
        } catch (error) {
            if (error.status === 401 || error.status === 403) {
                return null;
            }
            if (!current()) {
                return undefined;
            }
            onRetry();
            await wait(Math.min(15000, 1000 * 2 ** attempt));
            if (!current()) {
                return undefined;
            }
        }
    }
};

export const AuthProvider = ({ children }) => {
    const [session, setSession] = useState({ loading: true, me: null });
    const hadToken = useRef(false);
    // Each sign-in, sign-out or initial refresh takes a number; only the latest one applies,
    // so a slow initial refresh can't overwrite a login.
    const sequence = useRef(0);

    const applyToken = useCallback(async (token, ticket = ++sequence.current) => {
        if (ticket !== sequence.current) {
            return;
        }
        // Screens that loaded before the session settled (or under the previous user)
        // refetch with the current permissions. A visitor staying a visitor needs nothing.
        const changed = Boolean(token) || hadToken.current;
        setAccessToken(token);
        let me = null;
        if (token) {
            me = await loadMeKeepingSession(
                () => ticket === sequence.current,
                // Don't hold the app on a spinner while offline.
                () => setSession((current) => ({ ...current, loading: false }))
            );
            if (ticket !== sequence.current) {
                return;
            }
            if (!me) {
                setAccessToken(null);
                token = null;
            }
        }
        hadToken.current = Boolean(token);
        setOutboxUser(me?.user?.id ?? null);
        setSession({ loading: false, me: me?.user ? me : null });
        if (changed) {
            bumpData();
        }
    }, []);

    useEffect(() => {
        setSessionLostHandler(() => {
            sequence.current += 1;
            hadToken.current = false;
            setOutboxUser(null);
            setSession({ loading: false, me: null });
            bumpData();
        });
        const ticket = ++sequence.current;
        requestRefresh()
            .then((result) => applyToken(result.accessToken, ticket))
            .catch(() => applyToken(null, ticket));
    }, [applyToken]);

    const login = useCallback(
        async (identifier, password) => {
            const ticket = ++sequence.current;
            const result = await rawRequest('/auth/login', {
                method: 'POST',
                body: { identifier, password },
                auth: false,
            });
            await applyToken(result.accessToken, ticket);
        },
        [applyToken]
    );

    const logout = useCallback(async () => {
        const ticket = ++sequence.current;
        try {
            await rawRequest('/auth/logout', { method: 'POST', auth: false });
        } finally {
            await applyToken(null, ticket);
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

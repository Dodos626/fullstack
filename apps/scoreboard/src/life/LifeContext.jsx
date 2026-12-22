import {
    createContext,
    lazy,
    Suspense,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useConfirm } from '../components/ui';
import { useI18n } from '../i18n/I18nContext';
import { useWakeLock } from '../hooks/useWakeLock';
import { createSession, setHeroLife } from './session';
import { heroHealth } from './setup';
import { ResumePill } from './ResumePill';

// The counter screen loads on first use.
const LifeCounter = lazy(() =>
    import('./LifeCounter').then((module) => ({ default: module.LifeCounter }))
);

const STORAGE_KEY = 'scoreboard.life';

const readStored = () => {
    try {
        const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
        return value && Array.isArray(value.seats) ? value : null;
    } catch {
        return null;
    }
};

const writeStored = (session) => {
    try {
        if (session) {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        } else {
            window.localStorage.removeItem(STORAGE_KEY);
        }
    } catch {
        // Storage full or unavailable: the game stays in memory.
    }
};

// Whether a game has anything worth asking about before it is replaced.
const inProgress = (session) =>
    session.games.length > 0 ||
    session.seats.some((seat) => seat.touched || seat.out || seat.player);

const LifeContext = createContext(null);

// One life counter game per phone, kept in storage so a locked screen, a reload or a back
// swipe never loses it. `open` is whether the counter is on screen; a closed game shows a
// Resume button. Concluding hands the result to a record sheet (`handoff`): closing that
// sheet comes back to the game, saving it ends the game.
export const LifeProvider = ({ children }) => {
    const { t } = useI18n();
    const { me } = useAuth();
    const confirm = useConfirm();
    const navigate = useNavigate();
    const userId = me?.user?.id ?? null;
    const [stored, setStored] = useState(readStored);
    const [open, setOpen] = useState(false);
    const [handoff, setHandoff] = useState(null);
    // Someone else logged in on this phone doesn't get the previous person's game.
    const session = stored && (!stored.userId || stored.userId === userId) ? stored : null;
    const pushed = useRef(false);
    // Toast actions (Rematch) call start long after the render that made them.
    const sessionRef = useRef(session);
    useEffect(() => {
        sessionRef.current = session;
    });

    useWakeLock(open);

    const update = useCallback((change) => {
        setStored((current) => {
            const next = typeof change === 'function' ? change(current) : change;
            writeStored(next);
            return next;
        });
    }, []);

    // Back (gesture or button) minimises the counter instead of leaving the page.
    useEffect(() => {
        if (!open) {
            return undefined;
        }
        if (!pushed.current) {
            window.history.pushState({ ...window.history.state, lifeCounter: true }, '');
            pushed.current = true;
        }
        const onPop = () => {
            pushed.current = false;
            setOpen(false);
        };
        window.addEventListener('popstate', onPop);
        return () => window.removeEventListener('popstate', onPop);
    }, [open]);

    const minimise = useCallback(() => {
        if (pushed.current && window.history.state?.lifeCounter) {
            pushed.current = false;
            window.history.back();
        }
        setOpen(false);
    }, []);

    const resume = useCallback(() => {
        setHandoff(null);
        setOpen(true);
    }, []);

    const discard = useCallback(() => {
        update(null);
        setHandoff(null);
        minimise();
    }, [update, minimise]);

    // Starts a game, after asking when another one is still going. The same tournament
    // table resumes instead.
    const start = useCallback(
        async (options) => {
            const current = sessionRef.current;
            if (current) {
                const sameTable = options.game && current.game?.id === options.game.id;
                if (sameTable) {
                    resume();
                    return;
                }
                if (inProgress(current)) {
                    const replace = await confirm({
                        title: t('life.replaceTitle'),
                        body: t('life.replaceBody', { name: current.leaderboard.name }),
                        confirmLabel: t('life.startNew'),
                        cancelLabel: t('life.keepOld'),
                        danger: true,
                    });
                    if (!replace) {
                        resume();
                        return;
                    }
                }
            }
            const created = { ...createSession(options), userId };
            update(created);
            setHandoff(null);
            setOpen(true);
            // Flesh and Blood seats that arrive with a hero start at the hero's life.
            if (created.fromHero) {
                for (const seat of created.seats.filter((entry) => entry.meta?.hero)) {
                    heroHealth(seat.meta.hero, created.leaderboard.format).then((health) =>
                        update((latest) =>
                            latest?.id === created.id
                                ? setHeroLife(latest, seat.key, seat.meta.hero, health)
                                : latest
                        )
                    );
                }
            }
        },
        [confirm, t, update, userId, resume]
    );

    // Leaves the counter for a result sheet. Tournament tables open on their tournament.
    const conclude = useCallback(
        (prefill) => {
            if (!session) {
                return;
            }
            setHandoff({
                sessionId: session.id,
                leaderboardId: session.leaderboard.id,
                tournamentId: session.tournament?.id ?? null,
                gameId: session.game?.id ?? null,
                prefill,
                routed: false,
            });
            if (!session.tournament) {
                minimise();
                return;
            }
            // The tournament page takes the counter's history entry: going back first would
            // race the navigation and could undo it.
            const replace = pushed.current && Boolean(window.history.state?.lifeCounter);
            pushed.current = false;
            setOpen(false);
            navigate(`/tournaments/${session.tournament.id}`, { replace });
        },
        [session, minimise, navigate]
    );

    // Tournament result sheets showing the counter's result. While none is on screen (the
    // player left the tournament page), the Resume button stays available.
    const [claims, setClaims] = useState(0);
    const claim = useCallback(() => {
        setClaims((count) => count + 1);
        return () => setClaims((count) => count - 1);
    }, []);
    const { pathname } = useLocation();
    // Leaving the tournament page once it was reached gives the game back: its sheet is gone
    // and won't reopen by itself. Until then the navigation may still be on its way.
    if (handoff?.tournamentId) {
        const onPage = pathname === `/tournaments/${handoff.tournamentId}`;
        if (onPage && !handoff.arrived) {
            setHandoff({ ...handoff, arrived: true });
        } else if (!onPage && handoff.arrived) {
            setHandoff(null);
        }
    }
    const waiting = Boolean(handoff) && !(handoff.tournamentId && handoff.routed && !claims);

    // The result was saved: the game is over.
    const finish = useCallback(() => {
        update(null);
        setHandoff(null);
    }, [update]);

    const markRouted = useCallback(
        () => setHandoff((current) => (current ? { ...current, routed: true } : current)),
        []
    );

    // The result can't go in (the table changed): keep the game, minimised.
    const release = useCallback(() => setHandoff(null), []);

    const value = useMemo(
        () => ({
            session,
            open,
            handoff,
            start,
            resume,
            minimise,
            discard,
            conclude,
            finish,
            markRouted,
            release,
            claim,
            update,
            // The prefill waiting for this tournament table's result sheet, if any.
            prefillFor: (gameId) => (handoff && handoff.gameId === gameId ? handoff.prefill : null),
        }),
        [
            session,
            open,
            handoff,
            start,
            resume,
            minimise,
            discard,
            conclude,
            finish,
            markRouted,
            release,
            claim,
            update,
        ]
    );

    return (
        <LifeContext.Provider value={value}>
            {children}
            {session && open && (
                <Suspense fallback={null}>
                    <LifeCounter />
                </Suspense>
            )}
            {session && !open && !waiting && <ResumePill session={session} onResume={resume} />}
        </LifeContext.Provider>
    );
};

const noLife = {
    session: null,
    open: false,
    handoff: null,
    prefillFor: () => null,
    start: () => {},
    resume: () => {},
    minimise: () => {},
    discard: () => {},
    conclude: () => {},
    finish: () => {},
    markRouted: () => {},
    release: () => {},
    claim: () => () => {},
    update: () => {},
};

export const useLife = () => useContext(LifeContext) || noLife;

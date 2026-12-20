import {
    createContext,
    lazy,
    Suspense,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useToast } from '../components/ui';

// The forms mount only while open (whenOpen), so their code loads on first use.
const form = (load, name) => {
    const Lazy = lazy(() => load().then((module) => ({ default: module[name] })));
    const Form = (props) =>
        props.open ? (
            <Suspense fallback={null}>
                <Lazy {...props} />
            </Suspense>
        ) : null;
    return Form;
};
const RecordGameSheet = form(() => import('../forms/RecordGameSheet'), 'RecordGameSheet');
const TournamentForm = form(() => import('../forms/TournamentForm'), 'TournamentForm');
const PlayerForm = form(() => import('../forms/PlayerForm'), 'PlayerForm');
const LeaderboardForm = form(() => import('../forms/LeaderboardForm'), 'LeaderboardForm');

// App-wide sheets: "Record game" (opened from a leaderboard, or as a rematch of one of its
// games) and "new tournament / player / leaderboard". Pages tell it which leaderboard is
// on screen so "New tournament" starts there.
const ActionsContext = createContext(null);

export const ActionsProvider = ({ children }) => {
    const { t } = useI18n();
    const { canEdit, isAdmin } = useAuth();
    const navigate = useNavigate();
    const toast = useToast();
    const club = useApi('/scoreboard/club', null, { interval: 15000 });
    const [pageLeaderboardId, setPageLeaderboardId] = useState(null);
    const [sheet, setSheet] = useState(null);

    const leaderboards = useMemo(() => club.data?.leaderboards || [], [club.data]);
    const active = useMemo(() => leaderboards.filter((entry) => entry.active), [leaderboards]);

    // Every game belongs to one leaderboard: `leaderboardId`, or the rematched game's.
    const openRecord = useCallback(
        ({ rematch, leaderboardId } = {}) =>
            setSheet({
                type: 'record',
                rematch,
                leaderboardId: leaderboardId ?? rematch?.leaderboardId,
                key: Date.now(),
            }),
        []
    );
    const openNew = useCallback(
        (type, options = {}) => setSheet({ type, ...options, key: Date.now() }),
        []
    );
    const close = () => setSheet(null);

    const value = useMemo(
        () => ({
            club,
            leaderboards,
            canRecord: canEdit && active.length > 0,
            openRecord,
            openNew,
            setPageLeaderboardId,
        }),
        [club, leaderboards, canEdit, active.length, openRecord, openNew]
    );

    const startId = sheet?.leaderboardId ?? pageLeaderboardId;
    const startLeaderboard = leaderboards.find((entry) => entry.id === startId);
    const recordLeaderboard = active.find((entry) => entry.id === sheet?.leaderboardId);

    return (
        <ActionsContext.Provider value={value}>
            {children}
            {canEdit && (
                <>
                    <RecordGameSheet
                        key={sheet?.type === 'record' ? sheet.key : 'record'}
                        open={sheet?.type === 'record' && Boolean(recordLeaderboard)}
                        leaderboard={recordLeaderboard}
                        rematch={sheet?.rematch}
                        onClose={close}
                        onSaved={close}
                        onRematch={(saved) => openRecord({ rematch: saved })}
                    />
                    <TournamentForm
                        key={sheet?.type === 'tournament' ? sheet.key : 'tournament'}
                        open={sheet?.type === 'tournament' && active.length > 0}
                        leaderboard={startLeaderboard?.active ? startLeaderboard : undefined}
                        leaderboards={active}
                        onClose={close}
                        onSaved={(result) => {
                            close();
                            navigate(`/tournaments/${result.tournament.id}`);
                        }}
                    />
                    <PlayerForm
                        key={sheet?.type === 'player' ? sheet.key : 'player'}
                        open={sheet?.type === 'player'}
                        initialName={sheet?.name}
                        onClose={close}
                        onSaved={(player) =>
                            toast(t('player.added', { name: player.displayName }), {
                                actions: [
                                    {
                                        label: t('common.open'),
                                        icon: 'arrowRight',
                                        onClick: () => navigate(`/players/${player.username}`),
                                    },
                                ],
                            })
                        }
                    />
                    <LeaderboardForm
                        key={sheet?.type === 'leaderboard' ? sheet.key : 'leaderboard'}
                        open={isAdmin && sheet?.type === 'leaderboard'}
                        onClose={close}
                        onSaved={(leaderboard) => navigate(`/${leaderboard.slug}`)}
                    />
                </>
            )}
        </ActionsContext.Provider>
    );
};

export const useActions = () => useContext(ActionsContext);

// Marks the leaderboard shown on the current page, so "Record game" and
// "New tournament" start on it.
export const usePageLeaderboard = (leaderboardId) => {
    const { setPageLeaderboardId } = useActions();
    useEffect(() => {
        if (!leaderboardId) {
            return undefined;
        }
        setPageLeaderboardId(leaderboardId);
        return () => setPageLeaderboardId(null);
    }, [leaderboardId, setPageLeaderboardId]);
};

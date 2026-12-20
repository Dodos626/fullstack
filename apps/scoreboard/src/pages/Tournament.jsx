import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import styles from './pages.module.css';
import {
    Badge,
    Button,
    Empty,
    Loadable,
    Menu,
    Section,
    Tabs,
    useConfirm,
    useToast,
} from '../components/ui';
import { Standings } from '../components/Standings';
import { GameCard } from '../components/GameCard';
import { RoundTimer } from '../components/RoundTimer';
import { PageActions } from '../components/Layout';
import { useApi } from '../hooks/useApi';
import { useTitle } from '../hooks/useTitle';
import { useSearchParam } from '../hooks/useSearchParam';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useGames } from '../games/GamesContext';
import { usePageLeaderboard } from '../actions/ActionsContext';
import { RecordGameSheet } from '../forms/RecordGameSheet';
import { TournamentForm } from '../forms/TournamentForm';
import { EntrantsSheet } from '../forms/EntrantsSheet';
import { SignupPanel } from '../components/SignupPanel';
import { Icon } from '../components/Icon';
import { MatchResultSheet } from '../forms/MatchResultSheet';
import { PushPrompt } from '../push/PushPrompt';
import { PrizesSheet } from '../forms/PrizesSheet';
import { FinalResults } from '../components/FinalResults';
import { MatchLine } from '../components/MatchLine';
import { Bracket, StageFlow } from '../components/Bracket';
import tstyles from './Tournament.module.css';
import {
    isElimination,
    matchTag,
    nextStep,
    plannedCut,
    plannedRounds,
    roundMatches,
    roundTitle,
} from '../games/tournament';
import { ResultsGrid } from '../components/ResultsGrid';
import { shareOrDownload, slugify } from '../share/share';
import { tournamentResultImage } from '../share/images';
import { ReportSheet } from '../forms/ReportSheet';
import { useCountdown } from '../hooks/useCountdown';
import { myTableIn, reportOf, reportStateFor, reporterName, seatOf } from '../games/report';

// The one main action for the tournament's current state, plus the round timer.
// Less common actions (re-pair, end early, reopen) live in the page's "⋯" menu.
const Controls = ({ data, busy, update, pair, finish }) => {
    const { t } = useI18n();
    const { tournament, structure } = data;
    const auto = structure.structure !== 'manual';

    // Paired events start by pairing round 1 (which also makes them live).
    if (tournament.status === 'draft') {
        return (
            <Button
                variant="primary"
                block
                disabled={busy}
                onClick={auto ? pair : () => update({ status: 'live' })}
                data-tour="tournamentAction"
            >
                <Icon name={auto ? 'swords' : 'next'} />
                {auto ? t('structure.startAndPair') : t('tournament.start')}
            </Button>
        );
    }

    if (tournament.status === 'finished') {
        return null;
    }

    const timer = (
        <div className={styles.controls} data-tour="tournamentTimer">
            {(auto ? [structure.roundMinutes || 50] : [50, 30]).map((minutes) => (
                <Button
                    key={minutes}
                    size="small"
                    disabled={busy}
                    onClick={() => update({ roundMinutes: minutes })}
                >
                    <Icon name="timer" />
                    {t('tournament.setTimer', { n: minutes })}
                </Button>
            ))}
            {tournament.roundEndsAt && (
                <Button size="small" disabled={busy} onClick={() => update({ roundMinutes: 0 })}>
                    {t('tournament.clearTimer')}
                </Button>
            )}
        </div>
    );

    if (auto) {
        const step = nextStep(data);
        return (
            <div className="stack">
                {step.kind === 'pair' && (
                    <Button
                        variant="primary"
                        block
                        disabled={busy}
                        onClick={pair}
                        data-tour="tournamentAction"
                    >
                        <Icon name="swords" />
                        {t('structure.pairRound', { n: step.round })}
                    </Button>
                )}
                {step.kind === 'cut' && (
                    <Button
                        variant="primary"
                        block
                        disabled={busy}
                        onClick={pair}
                        data-tour="tournamentAction"
                    >
                        <Icon name="trophy" />
                        {t('structure.startCut', { n: step.size })}
                    </Button>
                )}
                {step.kind === 'cut-next' && (
                    <Button
                        variant="primary"
                        block
                        disabled={busy}
                        onClick={pair}
                        data-tour="tournamentAction"
                    >
                        <Icon name="trophy" />
                        {t('structure.nextCutRound')}
                    </Button>
                )}
                {step.kind === 'done' && (
                    <Button
                        variant="primary"
                        block
                        disabled={busy}
                        onClick={() => update({ status: 'finished' })}
                        data-tour="tournamentAction"
                    >
                        <Icon name="check" />
                        {t('tournament.finish')}
                    </Button>
                )}
                {step.kind === 'wait' && (
                    <p className="small muted" style={{ textAlign: 'center' }}>
                        {t('structure.tablesLeft', { n: step.open })}
                    </p>
                )}
                {tournament.status === 'live' && timer}
            </div>
        );
    }

    return (
        <div className="stack">
            <div className={styles.controls}>
                <Button
                    disabled={busy || tournament.currentRound <= 1}
                    onClick={() => update({ currentRound: tournament.currentRound - 1 })}
                >
                    <Icon name="back" />
                    {t('tournament.previousRound')}
                </Button>
                <Button
                    variant="primary"
                    disabled={busy}
                    onClick={() => update({ currentRound: tournament.currentRound + 1 })}
                    data-tour="tournamentNext"
                >
                    {t('tournament.nextRound')}
                    <Icon name="next" />
                </Button>
            </div>
            {timer}
            <Button block disabled={busy} onClick={finish}>
                <Icon name="check" />
                {t('tournament.finish')}
            </Button>
        </div>
    );
};

// One paired table: players in seat order with the result once entered. In 1v1 the first
// player listed is the higher-ranked one, who chooses to play or draw; in pods Seat 1
// starts. Members tap a table to enter its result; players tap their own to report it.
const PairingCard = ({ game, round, canEdit, playerId, live, tag, colors, onOpen }) => {
    const { t } = useI18n();
    const done = game.status === 'completed';
    const report = reportOf(game);
    const seated = Boolean(seatOf(game, playerId));
    const reportable = live && seated && !done;
    const flag = report ? (report.disputed ? 'disputed' : 'reported') : null;
    const ordered = done
        ? [...game.participants].sort((a, b) => (a.placement ?? 9) - (b.placement ?? 9))
        : game.participants;
    const content = (
        <>
            <span className={tstyles.tableNo}>
                <span className="small">{t('game.table')}</span>
                <strong>{game.tableNumber}</strong>
                {tag && <span className={tstyles.matchTag}>{tag}</span>}
            </span>
            <span
                className={tstyles.tablePlayers}
                data-tour={
                    colors && game.shape === '1v1' && (canEdit || reportable)
                        ? 'tournamentColors'
                        : undefined
                }
            >
                {game.shape === '1v1' ? (
                    <span className={tstyles.versus}>
                        {game.participants.map((entry, index) => (
                            <span
                                key={entry.playerId}
                                className={`${tstyles.side} ${entry.result === 'win' ? tstyles.won : ''} ${done && entry.result === 'loss' ? tstyles.lost : ''}`}
                            >
                                {index === 1 && <span className="muted small">vs </span>}
                                {entry.player?.displayName}
                                {done && Number.isFinite(entry.score) && (
                                    <strong className="tabular"> {entry.score}</strong>
                                )}
                            </span>
                        ))}
                        {done ? (
                            <MatchLine game={game} className={tstyles.tableNote} />
                        ) : report ? null : (
                            <span className={tstyles.tableNote}>
                                {t('structure.chooses', {
                                    name:
                                        game.participants[0]?.player?.firstName ||
                                        game.participants[0]?.player?.displayName,
                                })}
                            </span>
                        )}
                    </span>
                ) : (
                    <ol className={tstyles.podList}>
                        {ordered.map((entry) => (
                            <li
                                key={entry.playerId}
                                className={entry.result === 'win' ? tstyles.won : ''}
                            >
                                <span
                                    className={tstyles.seat}
                                    title={
                                        done
                                            ? undefined
                                            : t('structure.seatN', { n: entry.meta?.seat })
                                    }
                                >
                                    {done ? entry.placement || '½' : entry.meta?.seat}
                                </span>
                                {entry.player?.displayName}
                                {!done && entry.meta?.seat === 1 && (
                                    <span className={tstyles.starts}>{t('structure.starts')}</span>
                                )}
                                {game.shape === 'teams' && entry.team ? (
                                    <span className="small muted"> · T{entry.team}</span>
                                ) : null}
                                {done && Number.isFinite(entry.score) ? (
                                    <strong className="small tabular"> {entry.score}</strong>
                                ) : null}
                                {done && entry.points ? (
                                    <span className="small muted"> · {entry.points}</span>
                                ) : null}
                            </li>
                        ))}
                    </ol>
                )}
                {report && (
                    <span
                        className={`${tstyles.tableNote} ${report.disputed ? tstyles.disputeNote : tstyles.reportNote}`}
                    >
                        {report.disputed
                            ? t('report.disputedNote', { name: reporterName(game, report) })
                            : t('report.waitingNote', { name: reporterName(game, report) })}
                    </span>
                )}
            </span>
            <span className={tstyles.tableState}>
                {done ? (
                    <Icon name="check" size={20} />
                ) : flag && (canEdit || seated) ? (
                    <span className={flag === 'disputed' ? tstyles.disputed : tstyles.enter}>
                        {flag === 'disputed'
                            ? t('report.disputed')
                            : report.reportedBy === playerId && !canEdit
                              ? t('report.waiting')
                              : t('report.review')}
                    </span>
                ) : canEdit ? (
                    <span className={tstyles.enter}>{t('structure.enterResult')}</span>
                ) : reportable ? (
                    <span className={tstyles.enter}>{t('report.action')}</span>
                ) : (
                    <span className={tstyles.playing}>{t('tournament.awaiting')}</span>
                )}
            </span>
        </>
    );
    const classes = `${tstyles.table} ${done ? tstyles.tableDone : ''} ${flag === 'disputed' ? tstyles.tableDisputed : flag ? tstyles.tableReported : ''} ${seated && !done ? tstyles.tableMine : ''}`;

    return canEdit || reportable ? (
        <button
            type="button"
            id={`table-${game.id}`}
            className={classes}
            onClick={() => onOpen(game, round)}
            data-tour="tournamentTable"
        >
            {content}
        </button>
    ) : (
        <Link to={`/games/${game.id}`} id={`table-${game.id}`} className={classes}>
            {content}
        </Link>
    );
};

// Organisers nudge every table of the current round that has no result yet. The server
// limits each table to one reminder every few minutes.
const RemindButton = ({ tournamentId }) => {
    const { t } = useI18n();
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const remind = async () => {
        setBusy(true);
        try {
            const result = await api.post(`/scoreboard/tournaments/${tournamentId}/remind`);
            if (!result.enabled) toast.error(t('push.remindOff'));
            else if (!result.tables) toast(t('push.remindedNone'));
            else toast(t('push.reminded', { n: result.tables }));
        } catch (error) {
            toast.error(error);
        } finally {
            setBusy(false);
        }
    };
    return (
        <Button size="small" onClick={remind} disabled={busy} data-tour="tournamentRemind">
            <Icon name="bell" size={16} />
            {t('push.remind')}
        </Button>
    );
};

// The viewer's own table in a live round, pinned above the rounds: where to sit, who
// they play, and the report / confirm action. Once the round timer runs out it reminds
// them to report.
const YourTable = ({ game, tournament, serverTime, playerId, onOpen }) => {
    const { t } = useI18n();
    const countdown = useCountdown(tournament.roundEndsAt, serverTime);
    const me = seatOf(game, playerId);
    const others = game.participants.filter((entry) => entry.playerId !== playerId);
    const state = reportStateFor(game, playerId);
    const report = reportOf(game);
    const late = countdown?.expired && state !== 'waiting';
    const names = others.map((entry) => entry.player?.displayName).join(', ');

    return (
        <div className="stack">
            {late && (
                <div className={tstyles.timeUpBanner} role="alert">
                    <Icon name="timer" size={20} />
                    <span>
                        <strong>{t('report.timeUp')}</strong>
                        <span className="small">{t('report.timeUpHint')}</span>
                    </span>
                </div>
            )}
            <section className={tstyles.yourTable} aria-label={t('report.yourTable')}>
                <span className={tstyles.tableNo}>
                    <span className="small">{t('game.table')}</span>
                    <strong>{game.tableNumber}</strong>
                </span>
                <span className={tstyles.yourTableBody}>
                    <span className={tstyles.yourTableLabel}>{t('report.yourTable')}</span>
                    <strong className="ellipsis">
                        {game.shape === '1v1' ? t('report.versus', { names }) : names}
                    </strong>
                    <span className="small muted">
                        {game.shape === '1v1'
                            ? game.participants[0]?.playerId === playerId
                                ? t('report.youChoose')
                                : t('structure.chooses', {
                                      name:
                                          game.participants[0]?.player?.firstName ||
                                          game.participants[0]?.player?.displayName,
                                  })
                            : me?.meta?.seat
                              ? `${t('structure.seatN', { n: me.meta.seat })}${me.meta.seat === 1 ? ` · ${t('structure.starts')}` : ''}`
                              : ''}
                    </span>
                    {report && (
                        <span
                            className={`small ${report.disputed ? tstyles.disputeNote : tstyles.reportNote}`}
                        >
                            {state === 'disputed'
                                ? t('report.disputedNote', { name: reporterName(game, report) })
                                : state === 'waiting'
                                  ? t('report.waitingYou')
                                  : t('report.toConfirm', { name: reporterName(game, report) })}
                        </span>
                    )}
                </span>
                <Button
                    variant={state === 'open' || state === 'confirm' ? 'primary' : undefined}
                    className={tstyles.yourTableAction}
                    onClick={() => onOpen(game)}
                >
                    <Icon name={state === 'confirm' ? 'check' : 'edit'} size={18} />
                    {state === 'confirm'
                        ? t('report.confirm')
                        : state === 'open'
                          ? t('report.action')
                          : t('report.view')}
                </Button>
            </section>
        </div>
    );
};

// Opens the live screen: full-screen TV mode on a big screen, the live view on a phone.
const LiveScreenLink = ({ id }) => {
    const { t } = useI18n();
    const wide = window.matchMedia?.('(min-width: 900px)').matches;
    return (
        <Link
            to={wide ? `/live/${id}?tv=1` : `/live/${id}`}
            className={tstyles.liveScreen}
            onClick={() => wide && document.documentElement.requestFullscreen?.().catch(() => {})}
        >
            <Icon name="tv" size={18} />
            {t('tv.liveScreen')}
        </Link>
    );
};

// Draft seating: each pod with its draft seats (seat 1 passes to seat 2 in pack 1).
const DraftPods = ({ data }) => {
    const { t } = useI18n();
    const pods = data.structure.draftPods;
    if (!pods?.length) return null;
    const name = (id) => data.entrants.find((entry) => entry.id === id)?.displayName || '?';
    return (
        <Section title={t('structure.draftSeating')}>
            <div className={tstyles.pods}>
                {pods.map((pod, index) => (
                    <div key={index} className={tstyles.podCard}>
                        <strong>{t('structure.draftPod', { n: index + 1 })}</strong>
                        <ol>
                            {pod.map((id, seat) => (
                                <li key={id}>
                                    <span className={tstyles.seat}>{seat + 1}</span>
                                    {name(id)}
                                </li>
                            ))}
                        </ol>
                    </div>
                ))}
            </div>
            <p className="small muted">{t('structure.draftSeatingHint')}</p>
        </Section>
    );
};

const Tiebreakers = ({ data }) => {
    const { t } = useI18n();
    const system =
        data.structure.structure === 'roundrobin'
            ? ['h2h', 'gwp', 'omwp']
            : data.structure.scoring === 'vp'
              ? ['totalVp', 'vpShare', 'seconds']
              : data.structure.scoring === 'fab'
                ? ['cmp', 'mlp']
                : data.structure.structure === 'pods'
                  ? ['omwp', 'mwp']
                  : ['omwp', 'gwp', 'ogwp'];
    // Tiebreakers are shown to 2 decimals but compared unrounded.
    // VP and second places are counts; everything else is a percentage.
    const percent = (value, key) =>
        value === undefined || value === null
            ? '–'
            : key === 'totalVp' || key === 'seconds' || key === 'h2h'
              ? String(value)
              : `${(value * 100).toFixed(2)}`;
    const rows = data.standings.filter((row) => row.games > 0);
    if (!rows.length || data.structure.structure === 'manual' || isElimination(data.structure)) {
        return null;
    }
    return (
        <Section title={t('structure.tiebreakers')}>
            <div className={tstyles.tbTable} role="table">
                <div role="row" className={tstyles.tbHead}>
                    <span role="columnheader">#</span>
                    <span role="columnheader" />
                    <span role="columnheader">{t('leaderboard.points')}</span>
                    {system.map((key) => (
                        <span role="columnheader" key={key}>
                            {t(`structure.tb.${key}`)}
                        </span>
                    ))}
                </div>
                {rows.map((row) => (
                    <div role="row" key={row.playerId} className={tstyles.tbRow}>
                        <span>{row.rank}</span>
                        <span className="ellipsis">{row.player?.displayName}</span>
                        <strong>{row.points}</strong>
                        {system.map((key) => (
                            <span key={key} className="tabular">
                                {percent(row.tiebreakers?.[key], key)}
                            </span>
                        ))}
                    </div>
                ))}
            </div>
        </Section>
    );
};

export const Tournament = () => {
    const { id } = useParams();
    const { t, label, formatDate, language } = useI18n();
    const { canManage: canManageEntity, me } = useAuth();
    const playerId = me?.player?.id ?? null;
    const { getGame, getFormat } = useGames();
    const navigate = useNavigate();
    const toast = useToast();
    const confirm = useConfirm();
    const state = useApi(`/scoreboard/tournaments/${id}`, null, { interval: 15000 });
    const [tab, setTab] = useSearchParam('tab', 'rounds');
    const [sheet, setSheet] = useState(null);
    const [openGame, setOpenGame] = useState(null);
    // A player's own table: { game, mode: 'report' | 'review' }; organisers review reports too.
    const [reporting, setReporting] = useState(null);
    const [busy, setBusy] = useState(false);
    usePageLeaderboard(state.data?.leaderboard.id);
    useTitle(state.data?.tournament.name || '');

    const call = async (request) => {
        setBusy(true);
        try {
            const next = await request();
            state.setData(next);
            return next;
        } catch (error) {
            toast.error(error);
            return null;
        } finally {
            setBusy(false);
        }
    };
    const update = (body) => call(() => api.patch(`/scoreboard/tournaments/${id}`, body));
    const pair = () => call(() => api.post(`/scoreboard/tournaments/${id}/pair`));

    const repair = async () => {
        if (
            await confirm({
                title: t('structure.repair'),
                body: t('structure.confirmRepair'),
                confirmLabel: t('structure.repair'),
                danger: true,
            })
        ) {
            call(() => api.delete(`/scoreboard/tournaments/${id}/pair`));
        }
    };

    const finishEarly = async () => {
        if (
            await confirm({
                title: t('structure.finishEarly'),
                body: t('structure.confirmFinish'),
                confirmLabel: t('tournament.finish'),
                danger: true,
            })
        ) {
            update({ status: 'finished' });
        }
    };

    const finish = async () => {
        if (
            await confirm({
                title: t('tournament.finishTitle'),
                body: t('tournament.finishBody'),
                confirmLabel: t('tournament.finish'),
            })
        ) {
            update({ status: 'finished' });
        }
    };

    const remove = async () => {
        if (
            !(await confirm({
                title: t('tournament.deleteTitle'),
                body: t('common.confirmDelete'),
                confirmLabel: t('common.delete'),
                danger: true,
            }))
        ) {
            return;
        }
        try {
            await api.delete(`/scoreboard/tournaments/${id}`);
            navigate('/', { replace: true });
        } catch (error) {
            toast.error(error);
        }
    };

    // After a table is reported, open the next unreported table of the same round.
    const advance = async (game) => {
        const next = await api.get(`/scoreboard/tournaments/${id}`).catch(() => null);
        if (next) {
            state.setData(next);
        }
        afterResult(next, game);
    };
    const afterResult = (data, game) => {
        const round = data?.rounds.find((entry) => entry.round === game.round);
        const next =
            round?.games
                .filter((entry) => entry.status !== 'completed' && entry.id !== game.id)
                .sort((a, b) => (a.tableNumber ?? 0) - (b.tableNumber ?? 0))
                .find((entry) => (entry.tableNumber ?? 0) > (game.tableNumber ?? 0)) ??
            round?.games.find((entry) => entry.status !== 'completed' && entry.id !== game.id);
        if (next && reportOf(next)) {
            setOpenGame(null);
            setReporting({ game: next, mode: 'review' });
        } else {
            setReporting(null);
            setOpenGame(next || null);
        }
    };

    return (
        <Loadable state={state}>
            {(data) => {
                const { tournament, leaderboard } = data;
                const canEdit = canManageEntity(tournament);
                const kind = getGame(leaderboard.gameType)?.tournamentKinds.find(
                    (entry) => entry.id === tournament.kind
                );
                const auto = data.structure.structure !== 'manual';
                const activeEntrants = data.entrants.filter((entry) => !entry.dropped);
                const currentRound = data.rounds.find(
                    (round) => round.round === tournament.currentRound
                );
                const seated = new Set(
                    (currentRound?.games || []).flatMap((game) =>
                        game.participants.map((entry) => entry.playerId)
                    )
                );
                const unseated = activeEntrants.filter((entry) => !seated.has(entry.id));
                const step = auto ? nextStep(data) : null;
                // Elimination and playoff matches need a winner: no draw button.
                const needsWinner = (game) =>
                    ['elim', 'cut'].includes(
                        data.rounds.find((entry) => entry.round === game?.round)?.phase
                    ) && game?.shape === '1v1';
                const untouched =
                    auto &&
                    data.structure.paired &&
                    currentRound?.games.every((game) => game.status !== 'completed');
                const hasResults = data.standings.some((row) => row.games > 0);
                const live = tournament.status === 'live';
                const myTable = auto && !canEdit ? myTableIn(data, playerId) : null;
                // Tables with a reported result open its review first; others the result sheet.
                const openTable = (game) => {
                    if (reportOf(game)) {
                        setReporting({ game, mode: 'review' });
                    } else if (canEdit) {
                        setOpenGame(game);
                    } else {
                        setReporting({ game, mode: 'report' });
                    }
                };
                // Kept fresh by polling, so an answer from the other player shows at once.
                const reportGame =
                    reporting &&
                    (data.rounds
                        .flatMap((round) => round.games)
                        .find((game) => game.id === reporting.game.id) ||
                        reporting.game);
                const reportSaved = (saved) => {
                    setReporting(null);
                    if (saved?.status === 'completed' && canEdit) {
                        advance(saved);
                    }
                };
                const share = async () => {
                    try {
                        const canvas = await tournamentResultImage(
                            tournament,
                            data.standings,
                            leaderboard,
                            {
                                language,
                                prizes: tournament.prizes,
                                formatLabel:
                                    label(
                                        getFormat(leaderboard.gameType, leaderboard.format)?.name
                                    ) || label(kind?.name),
                            }
                        );
                        const result = await shareOrDownload(
                            canvas,
                            `${slugify(tournament.name)}.png`,
                            `${tournament.name} · ${leaderboard.name}`
                        );
                        if (result === 'downloaded') {
                            toast(t('share.saved'));
                        }
                    } catch {
                        toast.error(t('share.failed'));
                    }
                };

                return (
                    <div className="stack-lg">
                        <PageActions>
                            <Menu
                                items={[
                                    {
                                        label: t('tournament.liveView'),
                                        icon: 'tv',
                                        to: `/live/${tournament.id}`,
                                    },
                                    {
                                        label: t('share.results'),
                                        icon: 'share',
                                        hidden: !hasResults,
                                        onClick: share,
                                    },
                                    {
                                        label: t('tournament.manageEntrants'),
                                        icon: 'users',
                                        hidden: !canEdit,
                                        onClick: () => setSheet('entrants'),
                                    },
                                    {
                                        label: t('prizes.title'),
                                        icon: 'award',
                                        hidden: !canEdit,
                                        onClick: () => setSheet('prizes'),
                                    },
                                    {
                                        label: t('structure.repair'),
                                        icon: 'undo',
                                        hidden: !canEdit || !untouched || busy,
                                        onClick: repair,
                                    },
                                    {
                                        label: t('structure.finishEarly'),
                                        icon: 'check',
                                        hidden:
                                            !canEdit ||
                                            !auto ||
                                            tournament.status !== 'live' ||
                                            step?.kind === 'done',
                                        onClick: finishEarly,
                                    },
                                    {
                                        label: t('tournament.reopen'),
                                        icon: 'repeat',
                                        hidden: !canEdit || tournament.status !== 'finished',
                                        onClick: () => update({ status: 'live' }),
                                    },
                                    {
                                        label: t('common.edit'),
                                        icon: 'edit',
                                        hidden: !canEdit,
                                        onClick: () => setSheet('edit'),
                                    },
                                    {
                                        label: t('common.delete'),
                                        icon: 'trash',
                                        danger: true,
                                        hidden: !canEdit || data.rounds.length > 0,
                                        onClick: remove,
                                    },
                                ]}
                            />
                        </PageActions>

                        <header className={styles.hero}>
                            <Link className="small muted" to={`/${leaderboard.slug}`}>
                                {leaderboard.name}
                            </Link>
                            <div className="spread">
                                <h1>{tournament.name}</h1>
                                <Badge live={tournament.status === 'live'}>
                                    {t(`tournament.status.${tournament.status}`)}
                                </Badge>
                            </div>
                            <div className={styles.heroMeta}>
                                <span>{label(kind?.name) || tournament.kind}</span>
                                {auto && (
                                    <span>
                                        {t(`structure.kind.${data.structure.structure}`) !==
                                            label(kind?.name) &&
                                            `${t(`structure.kind.${data.structure.structure}`)} · `}
                                        {isElimination(data.structure) && data.bracket
                                            ? t('elim.bracketOf', { size: data.bracket.size })
                                            : plannedCut(data.structure) > 0
                                              ? t('structure.plan', {
                                                    rounds: plannedRounds(data.structure),
                                                    cut: t('structure.topN', {
                                                        n: plannedCut(data.structure),
                                                    }),
                                                })
                                              : t('structure.planNoCut', {
                                                    rounds: plannedRounds(data.structure),
                                                })}
                                        {data.structure.planFixed && (
                                            <Icon
                                                name="lock"
                                                size={14}
                                                label={t('structure.planFixed')}
                                                style={{ marginLeft: 4, verticalAlign: '-2px' }}
                                            />
                                        )}
                                    </span>
                                )}
                                <span>{formatDate(tournament.startsAt)}</span>
                                <span>
                                    {t('tournament.entrantsCount', { n: activeEntrants.length })}
                                </span>
                            </div>
                            {tournament.notes && <p className="muted">{tournament.notes}</p>}
                        </header>

                        {tournament.status === 'finished' && (
                            <FinalResults
                                data={data}
                                canEdit={canEdit}
                                onShare={share}
                                onEditPrizes={() => setSheet('prizes')}
                            />
                        )}

                        {tournament.status === 'live' && (
                            <RoundTimer tournament={tournament} serverTime={data.serverTime} />
                        )}

                        {(data.signup.open || data.signup.entered) && (
                            <SignupPanel
                                data={data}
                                busy={busy}
                                setBusy={setBusy}
                                onChanged={state.setData}
                            />
                        )}

                        {tournament.status !== 'finished' && (data.signup.entered || myTable) && (
                            <PushPrompt />
                        )}

                        {tournament.status !== 'finished' && <LiveScreenLink id={tournament.id} />}

                        {canEdit && (
                            <Controls
                                data={data}
                                busy={busy}
                                update={update}
                                pair={pair}
                                finish={finish}
                            />
                        )}

                        {auto && tournament.status !== 'draft' && (
                            <StageFlow
                                bracket={data.bracket}
                                structure={data.structure}
                                status={tournament.status}
                                currentRound={tournament.currentRound}
                            />
                        )}

                        <Tabs
                            value={tab}
                            onChange={setTab}
                            tabs={[
                                { id: 'rounds', label: t('tournament.rounds') },
                                ...(data.bracket
                                    ? [{ id: 'bracket', label: t('bracket.title') }]
                                    : []),
                                ...(data.structure.structure === 'roundrobin'
                                    ? [{ id: 'grid', label: t('elim.gridTab') }]
                                    : []),
                                { id: 'standings', label: t('tournament.standings') },
                                {
                                    id: 'entrants',
                                    label: `${t('tournament.entrants')} · ${activeEntrants.length}`,
                                },
                            ]}
                        />

                        {tab === 'rounds' && (
                            <div className="stack-lg">
                                {myTable && (
                                    <YourTable
                                        game={myTable}
                                        tournament={tournament}
                                        serverTime={data.serverTime}
                                        playerId={playerId}
                                        onOpen={openTable}
                                    />
                                )}
                                {canEdit && tournament.status !== 'finished' && !auto && (
                                    <Button
                                        variant="primary"
                                        block
                                        onClick={() => setSheet('table')}
                                        data-tour="tournamentAction"
                                    >
                                        <Icon name="plus" />
                                        {t('tournament.addTable')} ·{' '}
                                        {t('tournament.round', {
                                            n: Math.max(1, tournament.currentRound),
                                        })}
                                    </Button>
                                )}
                                {data.rounds.length === 0 && (
                                    <Empty icon="swords">{t('tournament.noTables')}</Empty>
                                )}
                                {[...data.rounds].reverse().map((round) => {
                                    const shown = round.games;
                                    const done = round.games.filter(
                                        (game) => game.status === 'completed'
                                    ).length;
                                    const tags = roundMatches(round, data);
                                    const nameOf = (playerId) =>
                                        data.entrants.find((entry) => entry.id === playerId)
                                            ?.displayName;
                                    const restNames = (round.rest || [])
                                        .map(nameOf)
                                        .filter(Boolean);
                                    const lossNames = (round.losses || [])
                                        .map(nameOf)
                                        .filter(Boolean);
                                    const byeNames = round.byes
                                        .map(
                                            (playerId) =>
                                                data.entrants.find((entry) => entry.id === playerId)
                                                    ?.displayName
                                        )
                                        .filter(Boolean);
                                    return (
                                        <Section
                                            key={round.round}
                                            title={roundTitle(round, data, t)}
                                            action={
                                                <span className="row" style={{ gap: 8 }}>
                                                    <span className="small muted">
                                                        {t('structure.pairedTables', {
                                                            done,
                                                            total: round.games.length,
                                                        })}
                                                    </span>
                                                    {canEdit &&
                                                        live &&
                                                        round.round === tournament.currentRound &&
                                                        round.games.some(
                                                            (game) =>
                                                                game.status !== 'completed' &&
                                                                !reportOf(game)
                                                        ) && (
                                                            <RemindButton
                                                                tournamentId={tournament.id}
                                                            />
                                                        )}
                                                </span>
                                            }
                                        >
                                            {shown.map((game) =>
                                                auto ? (
                                                    <PairingCard
                                                        key={game.id}
                                                        game={game}
                                                        round={round}
                                                        canEdit={canEdit}
                                                        playerId={playerId}
                                                        live={live}
                                                        tag={
                                                            tags.get(game.id) &&
                                                            matchTag(
                                                                tags.get(game.id),
                                                                data.bracket,
                                                                t
                                                            )
                                                        }
                                                        colors={leaderboard.gameType === 'mtg'}
                                                        onOpen={openTable}
                                                    />
                                                ) : (
                                                    <GameCard
                                                        key={game.id}
                                                        game={{ ...game, leaderboard }}
                                                    />
                                                )
                                            )}
                                            {byeNames.length > 0 && (
                                                <p className="small muted">
                                                    {t('structure.byeFor', {
                                                        names: byeNames.join(', '),
                                                    })}
                                                </p>
                                            )}
                                            {lossNames.length > 0 && (
                                                <p className="small muted">
                                                    {t('late.lossFor', {
                                                        names: lossNames.join(', '),
                                                    })}
                                                </p>
                                            )}
                                            {restNames.length > 0 && (
                                                <p className="small muted">
                                                    {t('elim.sitsOut', {
                                                        names: restNames.join(', '),
                                                    })}
                                                </p>
                                            )}
                                        </Section>
                                    );
                                })}
                                {canEdit &&
                                    !auto &&
                                    unseated.length > 0 &&
                                    tournament.status === 'live' &&
                                    currentRound && (
                                        <p className="small muted">
                                            {t('tournament.bye')}:{' '}
                                            {unseated.map((entry) => entry.displayName).join(', ')}
                                        </p>
                                    )}
                            </div>
                        )}
                        {tab === 'bracket' && data.bracket && (
                            <Bracket bracket={data.bracket} entrants={data.entrants} />
                        )}
                        {tab === 'grid' && data.structure.structure === 'roundrobin' && (
                            <ResultsGrid data={data} />
                        )}
                        {tab === 'standings' && (
                            <div className="stack-lg">
                                <Standings
                                    rows={data.standings}
                                    recordLabel={
                                        data.structure.structure === 'pods' ||
                                        data.structure.structure === 'tables'
                                            ? (row) =>
                                                  t('structure.podRecord', {
                                                      wins: row.wins,
                                                      games: row.games,
                                                  })
                                            : undefined
                                    }
                                />
                                <Tiebreakers data={data} />
                            </div>
                        )}
                        {tab === 'entrants' && (
                            <div className="stack">
                                <DraftPods data={data} />
                                <Standings
                                    rows={data.entrants.map((entry) => ({
                                        playerId: entry.id,
                                        player: entry,
                                        dropped: entry.dropped,
                                        ...(data.standings.find(
                                            (row) => row.playerId === entry.id
                                        ) || {}),
                                        // No ranks before anyone has played.
                                        ...(data.standings.some((row) => row.games > 0)
                                            ? {}
                                            : { rank: 0 }),
                                    }))}
                                />
                                {canEdit && (
                                    <Button onClick={() => setSheet('entrants')}>
                                        <Icon name="users" />
                                        {t('tournament.manageEntrants')}
                                    </Button>
                                )}
                            </div>
                        )}

                        <ReportSheet
                            key={`review-${reportGame?.id}`}
                            open={reporting?.mode === 'review'}
                            game={reportGame}
                            mine={reportOf(reportGame)?.reportedBy === playerId}
                            organiser={canEdit}
                            onClose={() => setReporting(null)}
                            onSaved={reportSaved}
                            onReport={() => setReporting({ ...reporting, mode: 'report' })}
                            onEdit={() => {
                                setOpenGame(reportGame);
                                setReporting(null);
                            }}
                        />
                        {reporting?.mode === 'report' && reportGame.shape === '1v1' && (
                            <MatchResultSheet
                                key={reportGame.id}
                                open
                                report
                                game={reportGame}
                                bestOf={data.structure.bestOf || 1}
                                rounds={data.rounds}
                                leaderboard={leaderboard}
                                needsWinner={needsWinner(reportGame)}
                                onClose={() => setReporting(null)}
                                onSaved={reportSaved}
                            />
                        )}
                        {reporting?.mode === 'report' && reportGame.shape !== '1v1' && (
                            <RecordGameSheet
                                key={reportGame.id}
                                open
                                report
                                leaderboard={leaderboard}
                                placePlayers={reportGame.participants.map((entry) => entry.player)}
                                game={{ ...reportGame, leaderboard }}
                                tournament={{ ...tournament, bestOf: data.structure.bestOf }}
                                onClose={() => setReporting(null)}
                                onSaved={reportSaved}
                            />
                        )}

                        {canEdit && (
                            <>
                                <RecordGameSheet
                                    open={sheet === 'table'}
                                    leaderboard={leaderboard}
                                    placePlayers={unseated.length ? unseated : activeEntrants}
                                    tournament={{ ...tournament, bestOf: data.structure.bestOf }}
                                    nextTable={(currentRound?.games.length || 0) + 1}
                                    allowPending
                                    onClose={() => setSheet(null)}
                                    onSaved={() => setSheet(null)}
                                />
                                <PrizesSheet
                                    open={sheet === 'prizes'}
                                    tournament={tournament}
                                    onClose={() => setSheet(null)}
                                    onSaved={(next) => {
                                        state.setData(next);
                                        setSheet(null);
                                    }}
                                />
                                <EntrantsSheet
                                    open={sheet === 'entrants'}
                                    data={data}
                                    onClose={() => setSheet(null)}
                                    onChanged={(next) => state.setData(next)}
                                />
                                {openGame && openGame.shape === '1v1' && (
                                    <MatchResultSheet
                                        key={openGame.id}
                                        open
                                        game={openGame}
                                        bestOf={data.structure.bestOf || 1}
                                        rounds={data.rounds}
                                        leaderboard={leaderboard}
                                        needsWinner={needsWinner(openGame)}
                                        onClose={() => setOpenGame(null)}
                                        onSaved={() => advance(openGame)}
                                    />
                                )}
                                {openGame && openGame.shape !== '1v1' && (
                                    <RecordGameSheet
                                        key={openGame.id}
                                        open
                                        leaderboard={leaderboard}
                                        placePlayers={openGame.participants.map(
                                            (entry) => entry.player
                                        )}
                                        game={{ ...openGame, leaderboard }}
                                        tournament={{
                                            ...tournament,
                                            bestOf: data.structure.bestOf,
                                        }}
                                        onClose={() => setOpenGame(null)}
                                        onSaved={() =>
                                            auto ? advance(openGame) : setOpenGame(null)
                                        }
                                    />
                                )}
                                <TournamentForm
                                    open={sheet === 'edit'}
                                    leaderboard={leaderboard}
                                    tournament={tournament}
                                    structure={data.structure}
                                    onClose={() => setSheet(null)}
                                    onSaved={(next) => {
                                        state.setData(next);
                                        setSheet(null);
                                    }}
                                />
                            </>
                        )}
                    </div>
                );
            }}
        </Loadable>
    );
};

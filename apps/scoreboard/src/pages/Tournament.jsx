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
import { useSearchParam } from '../hooks/useSearchParam';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useGames } from '../games/GamesContext';
import { usePageLeaderboard } from '../actions/ActionsContext';
import { RecordGameSheet } from '../forms/RecordGameSheet';
import { TournamentForm } from '../forms/TournamentForm';
import { EntrantsSheet } from '../forms/EntrantsSheet';
import { Icon } from '../components/Icon';
import { MatchResultSheet } from '../forms/MatchResultSheet';
import tstyles from './Tournament.module.css';
import { shareOrDownload, slugify } from '../share/share';
import { tournamentResultImage } from '../share/images';

// What the "next" button does for automatically paired events.
const nextStep = (data) => {
    const { tournament, structure, rounds } = data;
    const active = data.entrants.filter((entry) => !entry.dropped).length;
    const plannedRounds = structure.rounds || structure.recommended.rounds;
    const plannedCut = structure.cut ?? structure.recommended.cut;
    const current = rounds.find((round) => round.round === tournament.currentRound);
    const open = current?.games.filter((game) => game.status !== 'completed').length || 0;
    const swissPlayed = rounds.filter((round) => round.phase !== 'cut').length;

    if (open > 0) return { kind: 'wait', open };
    if (structure.phase === 'cut') {
        const tables = current?.games.length || 0;
        return tables <= 1 ? { kind: 'done' } : { kind: 'cut-next' };
    }
    if (swissPlayed < plannedRounds) return { kind: 'pair', round: tournament.currentRound + 1 };
    if (plannedCut > 0 && active >= plannedCut) return { kind: 'cut', size: plannedCut };
    return { kind: 'done' };
};

// The one main action for the tournament's current state, plus the round timer.
// Less common actions (re-pair, end early, reopen) live in the page's "⋯" menu.
const Controls = ({ data, busy, update, pair }) => {
    const { t } = useI18n();
    const { tournament, structure } = data;
    const auto = structure.structure !== 'manual';

    if (tournament.status === 'draft') {
        return (
            <Button
                variant="primary"
                block
                disabled={busy}
                onClick={() => update({ status: 'live' })}
            >
                <Icon name="next" />
                {t('tournament.start')}
            </Button>
        );
    }

    if (tournament.status === 'finished') {
        return null;
    }

    const timer = (
        <div className={styles.controls}>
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
                    <Button variant="primary" block disabled={busy} onClick={pair}>
                        <Icon name="swords" />
                        {t('structure.pairRound', { n: step.round })}
                    </Button>
                )}
                {step.kind === 'cut' && (
                    <Button variant="primary" block disabled={busy} onClick={pair}>
                        <Icon name="trophy" />
                        {t('structure.startCut', { n: step.size })}
                    </Button>
                )}
                {step.kind === 'cut-next' && (
                    <Button variant="primary" block disabled={busy} onClick={pair}>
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
                >
                    {t('tournament.nextRound')}
                    <Icon name="next" />
                </Button>
            </div>
            {timer}
        </div>
    );
};

// One paired table: players in seat order with the result once entered. Members tap
// a 1v1 table to report the match score, or a pod to record placements.
const PairingCard = ({ game, round, canEdit, onOpen }) => {
    const { t } = useI18n();
    const done = game.status === 'completed';
    const ordered = done
        ? [...game.participants].sort((a, b) => (a.placement ?? 9) - (b.placement ?? 9))
        : game.participants;
    const content = (
        <>
            <span className={tstyles.tableNo}>
                <span className="small">{t('game.table')}</span>
                <strong>{game.tableNumber}</strong>
            </span>
            <span className={tstyles.tablePlayers}>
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
                    </span>
                ) : (
                    <ol className={tstyles.podList}>
                        {ordered.map((entry) => (
                            <li
                                key={entry.playerId}
                                className={entry.result === 'win' ? tstyles.won : ''}
                            >
                                <span className={tstyles.seat}>
                                    {done ? entry.placement : entry.meta?.seat}
                                </span>
                                {entry.player?.displayName}
                                {done && entry.points ? (
                                    <span className="small muted"> · {entry.points}</span>
                                ) : null}
                            </li>
                        ))}
                    </ol>
                )}
            </span>
            <span className={tstyles.tableState}>
                {done ? (
                    <Icon name="check" size={20} />
                ) : canEdit ? (
                    <span className={tstyles.enter}>{t('structure.enterResult')}</span>
                ) : (
                    <span className={tstyles.playing}>{t('tournament.awaiting')}</span>
                )}
            </span>
        </>
    );

    return canEdit ? (
        <button
            type="button"
            className={`${tstyles.table} ${done ? tstyles.tableDone : ''}`}
            onClick={() => onOpen(game, round)}
        >
            {content}
        </button>
    ) : (
        <Link
            to={`/games/${game.id}`}
            className={`${tstyles.table} ${done ? tstyles.tableDone : ''}`}
        >
            {content}
        </Link>
    );
};

const roundTitle = (round, data, t) => {
    if (round.phase !== 'cut') {
        const planned = data.structure.rounds || data.structure.recommended.rounds;
        return data.structure.structure === 'manual'
            ? t('tournament.round', { n: round.round })
            : t('structure.swissRound', { n: round.round, total: planned });
    }
    const size = round.games.reduce((sum, game) => sum + game.participants.length, 0);
    return round.games.length === 1 ? t('structure.final') : t('structure.playoff', { n: size });
};

const Tiebreakers = ({ data }) => {
    const { t } = useI18n();
    const system =
        data.structure.scoring === 'fab'
            ? ['cmp', 'mlp']
            : data.structure.structure === 'pods'
              ? ['omwp', 'mwp']
              : ['omwp', 'gwp', 'ogwp'];
    const percent = (value) =>
        value === undefined || value === null ? '–' : `${(value * 100).toFixed(1)}`;
    const rows = data.standings.filter((row) => row.games > 0);
    if (!rows.length || data.structure.structure === 'manual') return null;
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
                                {percent(row.tiebreakers?.[key])}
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
    const { canManage: canManageEntity } = useAuth();
    const { getGame, getFormat } = useGames();
    const navigate = useNavigate();
    const toast = useToast();
    const confirm = useConfirm();
    const state = useApi(`/scoreboard/tournaments/${id}`, null, { interval: 15000 });
    const [tab, setTab] = useSearchParam('tab', 'rounds');
    const [sheet, setSheet] = useState(null);
    const [openGame, setOpenGame] = useState(null);
    const [busy, setBusy] = useState(false);
    usePageLeaderboard(state.data?.leaderboard.id);

    const call = async (request) => {
        setBusy(true);
        try {
            const next = await request();
            state.setData(next);
            return next;
        } catch (error) {
            toast(error.message);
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
            toast(error.message);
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
        setOpenGame(next || null);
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
                const untouched =
                    auto &&
                    data.structure.paired &&
                    currentRound?.games.every((game) => game.status !== 'completed');
                const hasResults = data.standings.some((row) => row.games > 0);
                const share = async () => {
                    try {
                        const canvas = await tournamentResultImage(
                            tournament,
                            data.standings,
                            leaderboard,
                            {
                                language,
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
                        toast(t('share.failed'));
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
                                            tournament.status !== 'live' ||
                                            (auto && step?.kind === 'done'),
                                        onClick: auto
                                            ? finishEarly
                                            : () => update({ status: 'finished' }),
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
                                        {t(`structure.kind.${data.structure.structure}`)} ·{' '}
                                        {(data.structure.cut ?? data.structure.recommended.cut) > 0
                                            ? t('structure.plan', {
                                                  rounds:
                                                      data.structure.rounds ||
                                                      data.structure.recommended.rounds,
                                                  cut: t('structure.topN', {
                                                      n:
                                                          data.structure.cut ??
                                                          data.structure.recommended.cut,
                                                  }),
                                              })
                                            : t('structure.planNoCut', {
                                                  rounds:
                                                      data.structure.rounds ||
                                                      data.structure.recommended.rounds,
                                              })}
                                    </span>
                                )}
                                <span>{formatDate(tournament.startsAt)}</span>
                                <span>
                                    {t('tournament.entrantsCount', { n: activeEntrants.length })}
                                </span>
                            </div>
                            {tournament.notes && <p className="muted">{tournament.notes}</p>}
                        </header>

                        {tournament.status === 'live' && (
                            <RoundTimer tournament={tournament} serverTime={data.serverTime} />
                        )}

                        {canEdit && (
                            <Controls data={data} busy={busy} update={update} pair={pair} />
                        )}

                        <Tabs
                            value={tab}
                            onChange={setTab}
                            tabs={[
                                { id: 'rounds', label: t('tournament.rounds') },
                                { id: 'standings', label: t('tournament.standings') },
                                {
                                    id: 'entrants',
                                    label: `${t('tournament.entrants')} · ${activeEntrants.length}`,
                                },
                            ]}
                        />

                        {tab === 'rounds' && (
                            <div className="stack-lg">
                                {canEdit && tournament.status !== 'finished' && !auto && (
                                    <Button
                                        variant="primary"
                                        block
                                        onClick={() => setSheet('table')}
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
                                    const done = round.games.filter(
                                        (game) => game.status === 'completed'
                                    ).length;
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
                                                <span className="small muted">
                                                    {t('structure.pairedTables', {
                                                        done,
                                                        total: round.games.length,
                                                    })}
                                                </span>
                                            }
                                        >
                                            {round.games.map((game) =>
                                                auto ? (
                                                    <PairingCard
                                                        key={game.id}
                                                        game={game}
                                                        round={round}
                                                        canEdit={canEdit}
                                                        onOpen={(next) => setOpenGame(next)}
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
                        {tab === 'standings' && (
                            <div className="stack-lg">
                                <Standings
                                    rows={data.standings}
                                    recordLabel={
                                        data.structure.structure === 'pods'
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
                                <Standings
                                    rows={data.entrants.map((entry) => ({
                                        playerId: entry.id,
                                        player: entry,
                                        dropped: entry.dropped,
                                        ...(data.standings.find(
                                            (row) => row.playerId === entry.id
                                        ) || {}),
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

                        {canEdit && (
                            <>
                                <RecordGameSheet
                                    open={sheet === 'table'}
                                    leaderboards={[leaderboard]}
                                    placePlayers={unseated.length ? unseated : activeEntrants}
                                    tournament={tournament}
                                    nextTable={(currentRound?.games.length || 0) + 1}
                                    allowPending
                                    onClose={() => setSheet(null)}
                                    onSaved={() => setSheet(null)}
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
                                        singleGame={leaderboard.gameType === 'fab'}
                                        onClose={() => setOpenGame(null)}
                                        onSaved={() => advance(openGame)}
                                    />
                                )}
                                {openGame && openGame.shape !== '1v1' && (
                                    <RecordGameSheet
                                        key={openGame.id}
                                        open
                                        leaderboards={[leaderboard]}
                                        placePlayers={openGame.participants.map(
                                            (entry) => entry.player
                                        )}
                                        game={{ ...openGame, leaderboard }}
                                        tournament={tournament}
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

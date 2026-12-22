import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import styles from '../pages.module.css';
import tstyles from '../Tournament.module.css';
import { Badge, Button, Loadable, Menu, Section, Tabs, useToast } from '../../components/ui';
import { Standings } from '../../components/Standings';
import { RoundTimer } from '../../components/RoundTimer';
import { PageActions } from '../../components/Layout';
import { SignupPanel } from '../../components/SignupPanel';
import { Icon } from '../../components/Icon';
import { FinalResults } from '../../components/FinalResults';
import { Bracket, StageFlow } from '../../components/Bracket';
import { ResultsGrid } from '../../components/ResultsGrid';
import { DraftPods } from '../../components/tournament/DraftPods';
import { useApi } from '../../hooks/useApi';
import { useTitle } from '../../hooks/useTitle';
import { useSearchParam } from '../../hooks/useSearchParam';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useI18n } from '../../i18n/I18nContext';
import { useAuth } from '../../auth/AuthContext';
import { useGames } from '../../games/GamesContext';
import { usePageLeaderboard } from '../../actions/ActionsContext';
import { PushPrompt } from '../../push/PushPrompt';
import { isElimination, nextStep, plannedCut, plannedRounds } from '../../games/tournament';
import { shareOrDownload, slugify } from '../../share/share';
import { tournamentResultImage } from '../../share/images';
import { myTableIn, reportOf } from '../../games/report';
import { Controls } from './Controls';
import { RoundsTab } from './RoundsTab';
import { Tiebreakers } from './Tiebreakers';
import { TournamentSheets } from './TournamentSheets';
import { useTournamentActions } from './useTournamentActions';
import { useActions } from '../../actions/ActionsContext';
import { useLife } from '../../life/LifeContext';
import { lifeSetup, tableMeta, tableSeats } from '../../life/setup';
import { useTableHandoff } from '../../life/useTableHandoff';

const DRAFT_CLASSES = { pods: tstyles.pods, pod: tstyles.podCard, seat: tstyles.seat };

// Opens the live screen: full-screen TV mode on a big screen, the live view on a phone.
const LiveScreenLink = ({ id }) => {
    const { t } = useI18n();
    const wide = useMediaQuery('(min-width: 900px)');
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

const Plan = ({ data, kind }) => {
    const { t, label } = useI18n();
    const { structure } = data;
    const name = t(`structure.kind.${structure.structure}`);
    return (
        <span>
            {name !== label(kind?.name) && `${name} · `}
            {isElimination(structure) && data.bracket
                ? t('elim.bracketOf', { size: data.bracket.size })
                : plannedCut(structure) > 0
                  ? t('structure.plan', {
                        rounds: plannedRounds(structure),
                        cut: t('structure.topN', { n: plannedCut(structure) }),
                    })
                  : t('structure.planNoCut', { rounds: plannedRounds(structure) })}
            {structure.planFixed && (
                <Icon
                    name="lock"
                    size={14}
                    label={t('structure.planFixed')}
                    style={{ marginLeft: 4, verticalAlign: '-2px' }}
                />
            )}
        </span>
    );
};

export const Tournament = () => {
    const { id } = useParams();
    const { t, label, formatDate, language } = useI18n();
    const { canManage: canManageEntity, me } = useAuth();
    const playerId = me?.player?.id ?? null;
    const { getGame, getFormat } = useGames();
    const toast = useToast();
    const state = useApi(`/scoreboard/tournaments/${id}`, null, { interval: 15000 });
    const [tabParam, setTab] = useSearchParam('tab', 'rounds');
    const [sheet, setSheet] = useState(null);
    const actions = useTournamentActions(id, state);
    const { busy, setBusy, update, pair, finish } = actions;
    const life = useLife();
    const { leaderboards } = useActions();
    const loaded = state.data;
    const canEditLoaded = loaded ? canManageEntity(loaded.tournament) : false;
    const { setOpenGame, setReporting } = actions;
    useTableHandoff(loaded, {
        canEdit: canEditLoaded,
        openResult: setOpenGame,
        openReport: useCallback((game) => setReporting({ game, mode: 'report' }), [setReporting]),
        openReview: useCallback((game) => setReporting({ game, mode: 'review' }), [setReporting]),
    });
    // Rules of a life counter game at a table, or null (board games, team tables).
    const lifeForTable = (data, game) => {
        const board =
            leaderboards.find((entry) => entry.id === data.leaderboard.id) || data.leaderboard;
        return game
            ? lifeSetup(board, getFormat(data.leaderboard.gameType, data.leaderboard.format), {
                  table: game,
                  bestOf: data.structure.bestOf || 1,
              })
            : null;
    };
    const playTable = (data, game) => {
        const setup = lifeForTable(data, game);
        if (!setup) return;
        const seats = tableSeats(game);
        // The open result sheet closes; the counter takes over.
        actions.setOpenGame(null);
        actions.setReporting(null);
        life.start({
            leaderboard: data.leaderboard,
            ...setup,
            players: seats.map((entry) => entry.player),
            metas: seats.map(tableMeta),
            tournament: data.tournament,
            game,
            needsWinner:
                ['elim', 'cut'].includes(
                    data.rounds.find((entry) => entry.round === game.round)?.phase
                ) && game.shape === '1v1',
        });
    };
    usePageLeaderboard(state.data?.leaderboard.id);
    useTitle(state.data?.tournament.name || '');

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
                const live = tournament.status === 'live';
                const view = {
                    auto,
                    canEdit,
                    live,
                    playerId,
                    currentRound,
                    activeEntrants,
                    unseated: activeEntrants.filter((entry) => !seated.has(entry.id)),
                    myTable: auto && !canEdit ? myTableIn(data, playerId) : null,
                };
                const step = auto ? nextStep(data) : null;
                const untouched =
                    auto &&
                    data.structure.paired &&
                    currentRound?.games.every((game) => game.status !== 'completed');
                const hasResults = data.standings.some((row) => row.games > 0);
                const tabs = [
                    { id: 'rounds', label: t('tournament.rounds') },
                    ...(data.bracket ? [{ id: 'bracket', label: t('bracket.title') }] : []),
                    ...(data.structure.structure === 'roundrobin'
                        ? [{ id: 'grid', label: t('elim.gridTab') }]
                        : []),
                    { id: 'standings', label: t('tournament.standings') },
                    {
                        id: 'entrants',
                        label: `${t('tournament.entrants')} · ${activeEntrants.length}`,
                    },
                ];
                // A link to a tab this tournament doesn't have shows the rounds.
                const tab = tabs.some((entry) => entry.id === tabParam) ? tabParam : 'rounds';
                // Tables with a reported result open its review first; others the result sheet.
                const openTable = (game) => {
                    if (reportOf(game)) {
                        actions.setReporting({ game, mode: 'review' });
                    } else if (canEdit) {
                        actions.setOpenGame(game);
                    } else {
                        actions.setReporting({ game, mode: 'report' });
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
                                        onClick: actions.repair,
                                    },
                                    {
                                        label: t('structure.finishEarly'),
                                        icon: 'check',
                                        hidden: !canEdit || !auto || !live || step?.kind === 'done',
                                        onClick: actions.finishEarly,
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
                                        onClick: actions.remove,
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
                                <Badge live={live}>
                                    {t(`tournament.status.${tournament.status}`)}
                                </Badge>
                            </div>
                            <div className={styles.heroMeta}>
                                <span>{label(kind?.name) || tournament.kind}</span>
                                {auto && <Plan data={data} kind={kind} />}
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

                        {live && (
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

                        {tournament.status !== 'finished' &&
                            (data.signup.entered || view.myTable) && <PushPrompt />}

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

                        <Tabs value={tab} onChange={setTab} tabs={tabs} />

                        {tab === 'rounds' && (
                            <RoundsTab
                                data={data}
                                view={view}
                                onOpenTable={openTable}
                                onAddTable={() => setSheet('table')}
                                onLifeCounter={
                                    view.myTable && lifeForTable(data, view.myTable)
                                        ? () => playTable(data, view.myTable)
                                        : null
                                }
                            />
                        )}
                        {tab === 'bracket' && (
                            <Bracket bracket={data.bracket} entrants={data.entrants} />
                        )}
                        {tab === 'grid' && <ResultsGrid data={data} />}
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
                                {data.structure.draftPods?.length > 0 && (
                                    <Section title={t('structure.draftSeating')}>
                                        <DraftPods
                                            pods={data.structure.draftPods}
                                            name={(entrantId) =>
                                                data.entrants.find(
                                                    (entry) => entry.id === entrantId
                                                )?.displayName || '?'
                                            }
                                            classes={{ ...DRAFT_CLASSES, hint: 'small muted' }}
                                        />
                                    </Section>
                                )}
                                <Standings
                                    rows={data.entrants.map((entry) => ({
                                        playerId: entry.id,
                                        player: entry,
                                        dropped: entry.dropped,
                                        ...(data.standings.find(
                                            (row) => row.playerId === entry.id
                                        ) || {}),
                                        // No ranks before anyone has played.
                                        ...(hasResults ? {} : { rank: 0 }),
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

                        <TournamentSheets
                            data={data}
                            state={state}
                            view={view}
                            sheet={sheet}
                            setSheet={setSheet}
                            actions={actions}
                            onLifeCounter={live ? (game) => playTable(data, game) : null}
                            canLifeCounter={(game) => Boolean(lifeForTable(data, game))}
                        />
                    </div>
                );
            }}
        </Loadable>
    );
};

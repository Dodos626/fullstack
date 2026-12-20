import { useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import styles from './pages.module.css';
import dstyles from '../components/domain.module.css';
import { Columns } from '../components/Charts';
import {
    Avatar,
    Badge,
    Button,
    Card,
    Chip,
    ChipRow,
    Empty,
    Loadable,
    Menu,
    Section,
    Tabs,
} from '../components/ui';
import { PageActions } from '../components/Layout';
import { useActions, usePageLeaderboard } from '../actions/ActionsContext';
import { useSearchParam } from '../hooks/useSearchParam';
import { MIN_RANKED_GAMES, Podium, Standings } from '../components/Standings';
import { GameCard } from '../components/GameCard';
import { FieldStats, StatTiles } from '../components/Stats';
import { LeaderboardStats } from '../components/LeaderboardStats';
import { useApi } from '../hooks/useApi';
import { useTitle } from '../hooks/useTitle';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useGames } from '../games/GamesContext';
import { LeaderboardForm } from '../forms/LeaderboardForm';
import { Icon } from '../components/Icon';
import { GameMark } from '../components/GameMark';
import { logoFor } from '../games/presentation';
import { Pager } from '../components/Pager';

const History = ({ base, filter }) => {
    const { t } = useI18n();
    const [pageParam, setPageParam] = useSearchParam('page', '1');
    const page = Math.max(1, Number(pageParam) || 1);
    const setPage = (next) => {
        setPageParam(String(next));
        window.scrollTo({ top: 0 });
    };
    const state = useApi(`${base}/games`, { page, pageSize: 15, ...filter });

    return (
        <Loadable state={state}>
            {(data) =>
                data.games.length === 0 ? (
                    <Empty>{t('leaderboard.noGames')}</Empty>
                ) : (
                    <div className="stack">
                        {data.games.map((game) => (
                            <GameCard key={game.id} game={game} />
                        ))}
                        <Pager
                            page={page}
                            total={data.total}
                            pageSize={data.pageSize}
                            onPage={setPage}
                        />
                    </div>
                )
            }
        </Loadable>
    );
};

const WIDE = '(min-width: 1100px)';
const subscribeWide = (callback) => {
    const query = window.matchMedia(WIDE);
    query.addEventListener('change', callback);
    return () => query.removeEventListener('change', callback);
};
const isWide = () => window.matchMedia(WIDE).matches;

// Desktop only: the latest games beside the standings.
const RecentGames = ({ base, filter, onMore }) => {
    const { t } = useI18n();
    const state = useApi(`${base}/games`, { page: 1, pageSize: 5, ...filter });

    if (!state.data?.games.length) {
        return null;
    }

    return (
        <Section
            title={t('place.recent')}
            action={
                <Button size="small" variant="ghost" onClick={onMore}>
                    {t('leaderboard.history')}
                    <Icon name="next" size={16} />
                </Button>
            }
        >
            <div className="stack">
                {state.data.games.map((game) => (
                    <GameCard key={game.id} game={game} />
                ))}
            </div>
        </Section>
    );
};

const Tournaments = ({ tournaments }) => {
    const { t, formatDate } = useI18n();

    if (tournaments.length === 0) {
        return <Empty>{t('leaderboard.noTournaments')}</Empty>;
    }

    return (
        <div className="stack">
            {tournaments.map((tournament) => (
                <Card key={tournament.id} to={`/tournaments/${tournament.id}`} className="spread">
                    <span className="grow">
                        <strong className="ellipsis" style={{ display: 'block' }}>
                            {tournament.name}
                        </strong>
                        <span className="small muted">{formatDate(tournament.startsAt)}</span>
                    </span>
                    <Badge live={tournament.status === 'live'}>
                        {t(`tournament.status.${tournament.status}`)}
                    </Badge>
                </Card>
            ))}
        </div>
    );
};

export const Leaderboard = () => {
    const { leaderboardSlug } = useParams();
    const { t, label } = useI18n();
    const { canEdit, isAdmin } = useAuth();
    const { getGame, getFormat, gameFields, allFields } = useGames();
    const { openNew, openRecord } = useActions();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const tab = searchParams.get('tab') || 'standings';
    const [editing, setEditing] = useState(false);
    const setTab = (next) =>
        setSearchParams(
            (current) => {
                const copy = new URLSearchParams(current);
                copy.delete('page');
                copy.delete('stat');
                if (next === 'standings') {
                    copy.delete('tab');
                } else {
                    copy.set('tab', next);
                }
                return copy;
            },
            { replace: true }
        );
    const filter = searchParams.get('filterValue')
        ? {
              filterKey: searchParams.get('filterKey'),
              filterValue: searchParams.get('filterValue'),
          }
        : {};
    const setFilter = (next) =>
        setSearchParams(
            (current) => {
                const copy = new URLSearchParams(current);
                copy.delete('filterKey');
                copy.delete('filterValue');
                copy.delete('page');
                if (next.filterValue) {
                    copy.set('filterKey', next.filterKey);
                    copy.set('filterValue', next.filterValue);
                }
                return copy;
            },
            { replace: true }
        );
    const base = `/scoreboard/leaderboards/by-slug/${leaderboardSlug}`;
    const state = useApi(base, filter);
    usePageLeaderboard(state.data?.leaderboard.id);
    useTitle(state.data?.leaderboard.name || '');
    const wide = useSyncExternalStore(subscribeWide, isWide);

    return (
        <Loadable state={state}>
            {(data) => {
                const { leaderboard } = data;
                const game = getGame(leaderboard.gameType);
                const format = getFormat(leaderboard.gameType, leaderboard.format);
                const filterField = gameFields(leaderboard).find((field) => field.filterable);
                // Built from every game, so the chips stay after one is chosen.
                const filterValues = filterField ? data.filterOptions?.[filterField.key] || [] : [];
                const top = data.standings[0];

                return (
                    <div className="stack-lg">
                        {isAdmin && (
                            <PageActions>
                                <Menu
                                    items={[
                                        {
                                            label: t('leaderboard.edit'),
                                            icon: 'edit',
                                            onClick: () => setEditing(true),
                                        },
                                    ]}
                                />
                            </PageActions>
                        )}
                        <header className={styles.hero}>
                            {logoFor(leaderboard.gameType, leaderboard.format) && (
                                <GameMark
                                    gameType={leaderboard.gameType}
                                    format={leaderboard.format}
                                    variant="logo"
                                    size={56}
                                    className={styles.heroLogo}
                                />
                            )}
                            <h1>{leaderboard.name}</h1>
                            {leaderboard.mode === 'casual' && (
                                <span>
                                    <Badge>{t('leaderboard.casual')}</Badge>
                                </span>
                            )}
                            <div className={styles.heroMeta}>
                                <span>
                                    {label(game?.name)} · {label(format?.name)}
                                </span>
                                <span>
                                    {t('leaderboard.totalGames', { n: data.totals.games })} ·{' '}
                                    {t('leaderboard.totalPlayers', { n: data.totals.players })}
                                </span>
                            </div>
                            {leaderboard.description && (
                                <p className="muted">{leaderboard.description}</p>
                            )}
                            {canEdit && leaderboard.active && (
                                <div className={styles.heroActions}>
                                    <Button
                                        variant="primary"
                                        onClick={() =>
                                            openRecord({ leaderboardId: leaderboard.id })
                                        }
                                    >
                                        <Icon name="plus" />
                                        {t('leaderboard.recordHere')}
                                    </Button>
                                    <Button
                                        onClick={() =>
                                            openNew('tournament', {
                                                leaderboardId: leaderboard.id,
                                            })
                                        }
                                    >
                                        <Icon name="swords" />
                                        {t('leaderboard.newTournament')}
                                    </Button>
                                </div>
                            )}
                        </header>

                        {filterField && filterValues.length > 1 && (
                            <ChipRow tour="filters">
                                <Chip
                                    active={!filter.filterValue}
                                    aria-pressed={!filter.filterValue}
                                    onClick={() => setFilter({})}
                                >
                                    {t('common.all')}
                                </Chip>
                                {filterValues.map((entry) => (
                                    <Chip
                                        key={entry.value}
                                        active={
                                            filter.filterValue?.toLowerCase() ===
                                            entry.value.toLowerCase()
                                        }
                                        aria-pressed={
                                            filter.filterValue?.toLowerCase() ===
                                            entry.value.toLowerCase()
                                        }
                                        onClick={() =>
                                            setFilter({
                                                filterKey: filterField.key,
                                                filterValue: entry.value,
                                            })
                                        }
                                    >
                                        {entry.value} · {entry.games}
                                    </Chip>
                                ))}
                            </ChipRow>
                        )}

                        <Tabs
                            tour="leaderboardTabs"
                            value={tab}
                            onChange={setTab}
                            tabs={[
                                { id: 'standings', label: t('leaderboard.standings') },
                                { id: 'history', label: t('leaderboard.history') },
                                { id: 'tournaments', label: t('leaderboard.tournaments') },
                                { id: 'stats', label: t('leaderboard.stats') },
                            ]}
                        />

                        {tab === 'standings' && (
                            <div className={styles.standingsSplit}>
                                <div className="stack">
                                    <Podium
                                        rows={data.standings}
                                        minGames={
                                            leaderboard.mode === 'casual' ? 0 : MIN_RANKED_GAMES
                                        }
                                        casual={leaderboard.mode === 'casual'}
                                    />
                                    <Standings
                                        rows={data.standings}
                                        minGames={
                                            leaderboard.mode === 'casual' ? 0 : MIN_RANKED_GAMES
                                        }
                                        casual={leaderboard.mode === 'casual'}
                                        scoreLabel={
                                            format?.scored
                                                ? label(game?.score?.short || game?.score?.label)
                                                : undefined
                                        }
                                    />
                                    {leaderboard.mode === 'casual' ? (
                                        <p className="small muted">{t('leaderboard.casualHint')}</p>
                                    ) : (
                                        <p className="small muted">
                                            {t('leaderboard.pointsRules')}: {t('leaderboard.win')}{' '}
                                            {leaderboard.pointsConfig.win} · {t('leaderboard.draw')}{' '}
                                            {leaderboard.pointsConfig.draw} ·{' '}
                                            {t('leaderboard.loss')} {leaderboard.pointsConfig.loss}
                                            {leaderboard.pointsConfig.participation
                                                ? ` · ${t('leaderboard.participation')} +${leaderboard.pointsConfig.participation}`
                                                : ''}
                                            {leaderboard.pointsConfig.placement?.length
                                                ? ` · ${format?.scored ? t('leaderboard.byPlace') : t('shape.ffa')}: ${leaderboard.pointsConfig.placement.join('/')}`
                                                : ''}
                                        </p>
                                    )}
                                </div>
                                {wide && data.totals.games > 0 && (
                                    <RecentGames
                                        base={base}
                                        filter={filter}
                                        onMore={() => {
                                            setTab('history');
                                            window.scrollTo({ top: 0 });
                                        }}
                                    />
                                )}
                            </div>
                        )}
                        {tab === 'history' && <History base={base} filter={filter} />}
                        {tab === 'tournaments' && (
                            <div className="stack">
                                <Tournaments tournaments={data.tournaments} />
                            </div>
                        )}
                        {tab === 'stats' &&
                            (data.breakdowns ? (
                                <LeaderboardStats
                                    casual={leaderboard.mode === 'casual'}
                                    breakdowns={data.breakdowns}
                                    fields={allFields(leaderboard)}
                                    overview={
                                        <div className="stack-lg">
                                            {top && (
                                                <StatTiles
                                                    items={[
                                                        {
                                                            label: t('leaderboard.games'),
                                                            value: data.totals.games,
                                                        },
                                                        {
                                                            label: t('place.players'),
                                                            value: data.totals.players,
                                                        },
                                                        {
                                                            label: t('leaderboard.bestStreak'),
                                                            value: Math.max(
                                                                ...data.standings.map(
                                                                    (row) => row.bestWinStreak || 0
                                                                )
                                                            ),
                                                        },
                                                    ]}
                                                />
                                            )}
                                            {Object.keys(data.insights.numeric).length > 0 && (
                                                <StatTiles
                                                    items={Object.entries(
                                                        data.insights.numeric
                                                    ).flatMap(([key, entry]) => {
                                                        const field = allFields(leaderboard).find(
                                                            (item) => item.key === key
                                                        );
                                                        const name = label(field?.label) || key;
                                                        return [
                                                            {
                                                                label: `${t('stats.avg')} ${name}`,
                                                                value: entry.average,
                                                            },
                                                            {
                                                                label: `${t('stats.range')} ${name}`,
                                                                value: `${entry.min}–${entry.max}`,
                                                            },
                                                        ];
                                                    })}
                                                />
                                            )}
                                            <Section title={t('stats.activity')}>
                                                <Card>
                                                    <Columns
                                                        data={data.insights.monthly}
                                                        value={(entry) => entry.games}
                                                        label={(entry) => entry.month.slice(5)}
                                                    />
                                                </Card>
                                            </Section>
                                            {data.insights.rivalries.length > 0 && (
                                                <Section title={t('stats.topRivalries')}>
                                                    <div className={dstyles.list}>
                                                        {data.insights.rivalries.map((entry) => (
                                                            <Link
                                                                key={`${entry.a.id}-${entry.b.id}`}
                                                                to={`/vs/${entry.a.username}/${entry.b.username}?leaderboardId=${leaderboard.id}`}
                                                                className={styles.rivalryRow}
                                                            >
                                                                <span className="row ellipsis">
                                                                    <Avatar player={entry.a} />
                                                                    <span className="ellipsis">
                                                                        {entry.a.firstName}
                                                                    </span>
                                                                </span>
                                                                <span
                                                                    className="tabular"
                                                                    style={{ textAlign: 'center' }}
                                                                >
                                                                    <strong
                                                                        style={{
                                                                            color: 'var(--accent-text)',
                                                                        }}
                                                                    >
                                                                        {entry.aWins}
                                                                    </strong>
                                                                    {' – '}
                                                                    <strong
                                                                        style={{
                                                                            color: 'var(--danger-text)',
                                                                        }}
                                                                    >
                                                                        {entry.bWins}
                                                                    </strong>
                                                                </span>
                                                                <span
                                                                    className="row ellipsis"
                                                                    style={{
                                                                        justifyContent: 'flex-end',
                                                                    }}
                                                                >
                                                                    <span className="ellipsis">
                                                                        {entry.b.firstName}
                                                                    </span>
                                                                    <Avatar player={entry.b} />
                                                                </span>
                                                            </Link>
                                                        ))}
                                                    </div>
                                                </Section>
                                            )}
                                            {!data.breakdowns && (
                                                <Section>
                                                    <FieldStats
                                                        stats={data.stats}
                                                        fields={allFields(leaderboard)}
                                                    />
                                                </Section>
                                            )}
                                        </div>
                                    }
                                />
                            ) : (
                                <div className="stack-lg">
                                    {top && (
                                        <StatTiles
                                            items={[
                                                {
                                                    label: t('leaderboard.games'),
                                                    value: data.totals.games,
                                                },
                                                {
                                                    label: t('place.players'),
                                                    value: data.totals.players,
                                                },
                                                {
                                                    label: t('leaderboard.bestStreak'),
                                                    value: Math.max(
                                                        ...data.standings.map(
                                                            (row) => row.bestWinStreak || 0
                                                        )
                                                    ),
                                                },
                                            ]}
                                        />
                                    )}
                                    {Object.keys(data.insights.numeric).length > 0 && (
                                        <StatTiles
                                            items={Object.entries(data.insights.numeric).flatMap(
                                                ([key, entry]) => {
                                                    const field = allFields(leaderboard).find(
                                                        (item) => item.key === key
                                                    );
                                                    const name = label(field?.label) || key;
                                                    return [
                                                        {
                                                            label: `${t('stats.avg')} ${name}`,
                                                            value: entry.average,
                                                        },
                                                        {
                                                            label: `${t('stats.range')} ${name}`,
                                                            value: `${entry.min}–${entry.max}`,
                                                        },
                                                    ];
                                                }
                                            )}
                                        />
                                    )}
                                    <Section title={t('stats.activity')}>
                                        <Card>
                                            <Columns
                                                data={data.insights.monthly}
                                                value={(entry) => entry.games}
                                                label={(entry) => entry.month.slice(5)}
                                            />
                                        </Card>
                                    </Section>
                                    {data.insights.rivalries.length > 0 && (
                                        <Section title={t('stats.topRivalries')}>
                                            <div className={dstyles.list}>
                                                {data.insights.rivalries.map((entry) => (
                                                    <Link
                                                        key={`${entry.a.id}-${entry.b.id}`}
                                                        to={`/vs/${entry.a.username}/${entry.b.username}?leaderboardId=${leaderboard.id}`}
                                                        className={styles.rivalryRow}
                                                    >
                                                        <span className="row ellipsis">
                                                            <Avatar player={entry.a} />
                                                            <span className="ellipsis">
                                                                {entry.a.firstName}
                                                            </span>
                                                        </span>
                                                        <span
                                                            className="tabular"
                                                            style={{ textAlign: 'center' }}
                                                        >
                                                            <strong
                                                                style={{
                                                                    color: 'var(--accent-text)',
                                                                }}
                                                            >
                                                                {entry.aWins}
                                                            </strong>
                                                            {' – '}
                                                            <strong
                                                                style={{
                                                                    color: 'var(--danger-text)',
                                                                }}
                                                            >
                                                                {entry.bWins}
                                                            </strong>
                                                        </span>
                                                        <span
                                                            className="row ellipsis"
                                                            style={{ justifyContent: 'flex-end' }}
                                                        >
                                                            <span className="ellipsis">
                                                                {entry.b.firstName}
                                                            </span>
                                                            <Avatar player={entry.b} />
                                                        </span>
                                                    </Link>
                                                ))}
                                            </div>
                                        </Section>
                                    )}
                                    {!data.breakdowns && (
                                        <Section>
                                            <FieldStats
                                                stats={data.stats}
                                                fields={allFields(leaderboard)}
                                            />
                                        </Section>
                                    )}
                                </div>
                            ))}

                        {isAdmin && (
                            <LeaderboardForm
                                open={editing}
                                leaderboard={leaderboard}
                                onClose={() => setEditing(false)}
                                onSaved={(next) =>
                                    next.slug !== leaderboardSlug &&
                                    navigate(`/${next.slug}`, { replace: true })
                                }
                            />
                        )}
                    </div>
                );
            }}
        </Loadable>
    );
};

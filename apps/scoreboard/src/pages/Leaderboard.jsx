import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
    Fab,
    Loadable,
    Section,
    Tabs,
} from '../components/ui';
import { MIN_RANKED_GAMES, Podium, Standings } from '../components/Standings';
import { GameCard } from '../components/GameCard';
import { FieldStats, StatTiles } from '../components/Stats';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useGames } from '../games/GamesContext';
import { LeaderboardForm } from '../forms/LeaderboardForm';
import { RecordGameSheet } from '../forms/RecordGameSheet';
import { TournamentForm } from '../forms/TournamentForm';
import { Icon } from '../components/Icon';

const History = ({ base, filter }) => {
    const { t } = useI18n();
    const [page, setPage] = useState(1);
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
                        <div className="spread">
                            <Button
                                size="small"
                                disabled={page === 1}
                                onClick={() => setPage(page - 1)}
                                aria-label={t('common.previous')}
                            >
                                <Icon name="back" />
                            </Button>
                            <span className="small muted tabular">
                                {page} / {Math.max(1, Math.ceil(data.total / data.pageSize))}
                            </span>
                            <Button
                                size="small"
                                disabled={page * data.pageSize >= data.total}
                                onClick={() => setPage(page + 1)}
                                aria-label={t('common.next')}
                            >
                                <Icon name="next" />
                            </Button>
                        </div>
                    </div>
                )
            }
        </Loadable>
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
    const { canEdit } = useAuth();
    const { getGame, getFormat, gameFields, allFields } = useGames();
    const navigate = useNavigate();
    const [tab, setTab] = useState('standings');
    const [sheet, setSheet] = useState(null);
    const [rematch, setRematch] = useState(null);
    const [filter, setFilter] = useState({});
    const base = `/scoreboard/leaderboards/by-slug/${leaderboardSlug}`;
    const state = useApi(base, filter);

    return (
        <Loadable state={state}>
            {(data) => {
                const { leaderboard } = data;
                const game = getGame(leaderboard.gameType);
                const format = getFormat(leaderboard.gameType, leaderboard.format);
                const filterField = gameFields(leaderboard).find((field) => field.filterable);
                const filterValues = filterField ? data.stats[filterField.key] || [] : [];
                const top = data.standings[0];

                return (
                    <div className="stack-lg">
                        <header className={styles.hero}>
                            <div className="spread">
                                <h1>{leaderboard.name}</h1>
                                {canEdit && (
                                    <Button
                                        size="small"
                                        variant="ghost"
                                        onClick={() => setSheet('edit')}
                                    >
                                        {t('common.edit')}
                                    </Button>
                                )}
                            </div>
                            <div className={styles.heroMeta}>
                                <span>
                                    {label(game?.name)} · {label(format?.name)}
                                </span>
                                <span>
                                    {t('leaderboard.totals', {
                                        games: data.totals.games,
                                        players: data.totals.players,
                                    })}
                                </span>
                            </div>
                            {leaderboard.description && (
                                <p className="muted">{leaderboard.description}</p>
                            )}
                        </header>

                        {filterField && filterValues.length > 1 && (
                            <ChipRow>
                                <Chip active={!filter.filterValue} onClick={() => setFilter({})}>
                                    {t('common.all')}
                                </Chip>
                                {filterValues.map((entry) => (
                                    <Chip
                                        key={entry.value}
                                        active={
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
                            <div className="stack">
                                <Podium rows={data.standings} minGames={MIN_RANKED_GAMES} />
                                <Standings rows={data.standings} minGames={MIN_RANKED_GAMES} />
                                <p className="small muted">
                                    {t('leaderboard.pointsRules')}: {t('leaderboard.win')}{' '}
                                    {leaderboard.pointsConfig.win} · {t('leaderboard.draw')}{' '}
                                    {leaderboard.pointsConfig.draw} · {t('leaderboard.loss')}{' '}
                                    {leaderboard.pointsConfig.loss}
                                    {leaderboard.pointsConfig.participation
                                        ? ` · ${t('leaderboard.participation')} +${leaderboard.pointsConfig.participation}`
                                        : ''}
                                    {leaderboard.pointsConfig.placement?.length
                                        ? ` · ${t('shape.ffa')}: ${leaderboard.pointsConfig.placement.join('/')}`
                                        : ''}
                                </p>
                            </div>
                        )}
                        {tab === 'history' && <History base={base} filter={filter} />}
                        {tab === 'tournaments' && (
                            <div className="stack">
                                <Tournaments tournaments={data.tournaments} />
                                {canEdit && (
                                    <Button variant="ghost" onClick={() => setSheet('tournament')}>
                                        <Icon name="plus" />
                                        {t('leaderboard.newTournament')}
                                    </Button>
                                )}
                            </div>
                        )}
                        {tab === 'stats' && (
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
                                                            style={{ color: 'var(--accent-text)' }}
                                                        >
                                                            {entry.aWins}
                                                        </strong>
                                                        {' – '}
                                                        <strong
                                                            style={{ color: 'var(--danger-text)' }}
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
                                <Section>
                                    <FieldStats
                                        stats={data.stats}
                                        fields={allFields(leaderboard)}
                                    />
                                </Section>
                            </div>
                        )}

                        {canEdit && (
                            <>
                                {leaderboard.active && (
                                    <Fab
                                        onClick={() => {
                                            setRematch(null);
                                            setSheet('record');
                                        }}
                                    >
                                        <Icon name="plus" size={22} />
                                        {t('place.recordGame')}
                                    </Fab>
                                )}
                                <LeaderboardForm
                                    open={sheet === 'edit'}
                                    leaderboard={leaderboard}
                                    onClose={() => setSheet(null)}
                                    onSaved={(next) =>
                                        next.slug !== leaderboardSlug
                                            ? navigate(`/${next.slug}`, {
                                                  replace: true,
                                              })
                                            : state.reload()
                                    }
                                />
                                <RecordGameSheet
                                    key={rematch?.id ?? 'new'}
                                    open={sheet === 'record'}
                                    leaderboards={[leaderboard]}
                                    rematch={rematch}
                                    onClose={() => setSheet(null)}
                                    onSaved={() => {
                                        setSheet(null);
                                        state.reload();
                                    }}
                                    onRematch={(saved) => {
                                        setRematch(saved);
                                        setSheet('record');
                                    }}
                                />
                                <TournamentForm
                                    open={sheet === 'tournament'}
                                    leaderboard={leaderboard}
                                    onClose={() => setSheet(null)}
                                    onSaved={(result) =>
                                        navigate(`/tournaments/${result.tournament.id}`)
                                    }
                                />
                            </>
                        )}
                    </div>
                );
            }}
        </Loadable>
    );
};

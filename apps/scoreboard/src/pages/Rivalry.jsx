import { useMemo } from 'react';
import { useSearchParam } from '../hooks/useSearchParam';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import styles from './Rivalry.module.css';
import dstyles from '../components/domain.module.css';
import { Avatar, Card, Chip, ChipRow, Empty, Loadable, Section, Tabs } from '../components/ui';
import { SplitBar } from '../components/Charts';
import { GameCard } from '../components/GameCard';
import { MetaValue } from '../components/MetaValue';
import { PlayerSearch } from '../forms/PlayerSearch';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';
import { useTitle } from '../hooks/useTitle';
import { useGames } from '../games/GamesContext';
import { getPresentation } from '../games/presentation';
import { Icon } from '../components/Icon';

const RecordRows = ({ rows, a, b, field }) => (
    <div className={styles.recordList}>
        {rows.map((row) => (
            <div key={row.value ?? row.leaderboardId} className={styles.recordRow}>
                <div className="spread small">
                    <span className="ellipsis">
                        {field ? (
                            <MetaValue
                                field={field}
                                value={field.key === 'colors' ? [row.value] : row.value}
                            />
                        ) : (
                            row.name
                        )}
                        {field?.key === 'colors' && ` ${row.value}`}
                    </span>
                    <span className="tabular">
                        <strong style={{ color: 'var(--accent-text)' }}>{row.aWins}</strong>
                        {' – '}
                        <strong style={{ color: 'var(--danger-text)' }}>{row.bWins}</strong>
                        {row.draws ? <span className="muted"> · {row.draws}</span> : null}
                    </span>
                </div>
                <SplitBar left={row.aWins} draws={row.draws} right={row.bWins} height={8} />
            </div>
        ))}
        <div className="spread small muted">
            <span>{a.firstName}</span>
            <span>{b.firstName}</span>
        </div>
    </div>
);

const PickerCard = ({ fixed, onPick, label }) => (
    <Card className="stack" data-tour="rivalryPicker">
        <span className="small muted">{label}</span>
        {fixed && (
            <div className="row">
                <Avatar player={fixed} />
                <strong>{fixed.displayName}</strong>
            </div>
        )}
        <PlayerSearch exclude={new Set(fixed ? [fixed.id] : [])} onPick={onPick} />
    </Card>
);

// Lets people start a comparison from a single player (opponent not chosen yet).
export const RivalryPicker = () => {
    const { a } = useParams();
    const { t } = useI18n();
    const navigate = useNavigate();
    const state = useApi(a ? `/scoreboard/players/${a}` : null);
    useTitle(t('rivalry.title'));

    return (
        <div className="stack-lg">
            <header className="stack" style={{ gap: 6 }}>
                <h1>{t('rivalry.title')}</h1>
                <p className="muted">{t('rivalry.pickHint')}</p>
            </header>
            {state.data?.headToHead?.length > 0 && (
                <Section title={t('rivalry.frequent')}>
                    <div className="row-wrap">
                        {state.data.headToHead.slice(0, 12).map((entry) => (
                            <Chip
                                key={entry.playerId}
                                onClick={() => navigate(`/vs/${a}/${entry.player.username}`)}
                            >
                                {entry.player.displayName} · {entry.games}
                            </Chip>
                        ))}
                    </div>
                </Section>
            )}
            <PickerCard
                fixed={state.data?.player}
                label={t('rivalry.opponent')}
                onPick={(player) =>
                    a ? navigate(`/vs/${a}/${player.username}`) : navigate(`/vs/${player.username}`)
                }
            />
        </div>
    );
};

export const Rivalry = () => {
    const { a, b } = useParams();
    const { t, label, formatDate } = useI18n();
    const { getGame, allFields } = useGames();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [tab, setTab] = useSearchParam('tab', 'overview');
    const query = useMemo(() => Object.fromEntries(searchParams.entries()), [searchParams]);
    const scope = useMemo(() => {
        const copy = { ...query };
        delete copy.tab;
        return copy;
    }, [query]);
    const state = useApi(`/scoreboard/rivalry/${a}/${b}`, scope);
    useTitle(
        state.data ? `${state.data.a.displayName} ${t('game.vs')} ${state.data.b.displayName}` : ''
    );

    const setScope = (next) =>
        setSearchParams(
            Object.fromEntries(
                Object.entries({ ...next, tab: query.tab }).filter(([, value]) => value)
            ),
            { replace: true }
        );

    return (
        <Loadable state={state}>
            {(data) => {
                const pa = data.a;
                const pb = data.b;
                const record = data.record;
                const fields = data.scopes.leaderboards.flatMap((entry) => allFields(entry));
                const field = (key) => fields.find((entry) => entry.key === key);
                const titleKey = Object.keys(data.scopes.values)[0];
                const titleValues = titleKey ? data.scopes.values[titleKey] : [];
                const leader =
                    record.aWins === record.bWins ? null : record.aWins > record.bWins ? pa : pb;
                const leaderboardsForType = data.scopes.leaderboards.filter(
                    (entry) => !query.gameType || entry.gameType === query.gameType
                );

                return (
                    <div className="stack-lg">
                        <section className={styles.versus}>
                            <Link to={`/players/${pa.username}`} className={styles.side}>
                                <Avatar player={pa} size="large" />
                                <strong className="ellipsis">{pa.displayName}</strong>
                                <span
                                    className={styles.bigScore}
                                    style={{ color: 'var(--accent-text)' }}
                                >
                                    {record.aWins}
                                </span>
                            </Link>
                            <div className={styles.middle}>
                                <span className={styles.vs}>VS</span>
                                <span className="small muted tabular">
                                    {record.draws
                                        ? `${record.draws} ${t('result.draw').toLowerCase()}`
                                        : ''}
                                </span>
                            </div>
                            <Link to={`/players/${pb.username}`} className={styles.side}>
                                <Avatar player={pb} size="large" />
                                <strong className="ellipsis">{pb.displayName}</strong>
                                <span
                                    className={styles.bigScore}
                                    style={{ color: 'var(--danger-text)' }}
                                >
                                    {record.bWins}
                                </span>
                            </Link>
                        </section>

                        <SplitBar
                            left={record.aWins}
                            draws={record.draws}
                            right={record.bWins}
                            height={14}
                        />

                        <p className="small muted" style={{ textAlign: 'center' }}>
                            {record.games === 0
                                ? t('rivalry.never')
                                : leader
                                  ? t('rivalry.leads', {
                                        name: leader.firstName,
                                        games: record.games,
                                    })
                                  : t('rivalry.level', { games: record.games })}
                            {data.streak &&
                                data.streak.holder !== 'draw' &&
                                data.streak.count > 1 && (
                                    <>
                                        {' · '}
                                        {t('rivalry.onStreak', {
                                            name: (data.streak.holder === 'a' ? pa : pb).firstName,
                                            n: data.streak.count,
                                        })}
                                    </>
                                )}
                        </p>

                        <div className="stack" style={{ gap: 8 }} data-tour="rivalryScope">
                            <ChipRow>
                                <Chip
                                    active={
                                        !query.gameType &&
                                        !query.leaderboardId &&
                                        !query.filterValue
                                    }
                                    onClick={() => setScope({})}
                                >
                                    {t('rivalry.allGames')}
                                </Chip>
                                {data.scopes.gameTypes.length > 1 &&
                                    data.scopes.gameTypes.map((gameType) => (
                                        <Chip
                                            key={gameType}
                                            active={
                                                query.gameType === gameType && !query.leaderboardId
                                            }
                                            onClick={() => setScope({ gameType })}
                                        >
                                            <Icon name={getPresentation(gameType).icon} size={16} />{' '}
                                            {label(
                                                getGame(gameType)?.shortName ||
                                                    getGame(gameType)?.name
                                            )}
                                        </Chip>
                                    ))}
                            </ChipRow>
                            <ChipRow>
                                {leaderboardsForType.map((entry) => (
                                    <Chip
                                        key={entry.id}
                                        active={Number(query.leaderboardId) === entry.id}
                                        onClick={() =>
                                            setScope({
                                                gameType: query.gameType,
                                                leaderboardId: String(entry.id),
                                            })
                                        }
                                    >
                                        {entry.name} · {entry.games}
                                    </Chip>
                                ))}
                            </ChipRow>
                            {titleValues.length > 0 && (
                                <ChipRow>
                                    {titleValues.map((entry) => (
                                        <Chip
                                            key={entry.value}
                                            active={
                                                query.filterValue?.toLowerCase() ===
                                                entry.value.toLowerCase()
                                            }
                                            onClick={() =>
                                                setScope({
                                                    ...query,
                                                    filterKey: titleKey,
                                                    filterValue: entry.value,
                                                })
                                            }
                                        >
                                            {entry.value}
                                        </Chip>
                                    ))}
                                </ChipRow>
                            )}
                        </div>

                        <Tabs
                            tour="rivalryTabs"
                            value={tab}
                            onChange={setTab}
                            tabs={[
                                { id: 'overview', label: t('rivalry.overview') },
                                { id: 'breakdown', label: t('rivalry.breakdown') },
                                { id: 'history', label: t('rivalry.history') },
                            ]}
                        />

                        {record.games === 0 && data.together.games === 0 ? (
                            <Empty>{t('rivalry.never')}</Empty>
                        ) : (
                            <>
                                {tab === 'overview' && (
                                    <div className="stack-lg">
                                        <div className={styles.compare}>
                                            {[
                                                [t('rivalry.meetings'), record.games, record.games],
                                                [
                                                    t('leaderboard.winRate'),
                                                    `${record.aRate}%`,
                                                    `${record.bRate}%`,
                                                ],
                                                [
                                                    t('rivalry.gameWins'),
                                                    data.gameWins.a,
                                                    data.gameWins.b,
                                                ],
                                                [
                                                    t('rivalry.longestStreak'),
                                                    data.longestStreak.a,
                                                    data.longestStreak.b,
                                                ],
                                                ...(data.averagePlacement.a !== null
                                                    ? [
                                                          [
                                                              t('rivalry.avgPlace'),
                                                              data.averagePlacement.a,
                                                              data.averagePlacement.b,
                                                          ],
                                                      ]
                                                    : []),
                                            ].map(([name, left, right]) => (
                                                <div key={name} className={styles.compareRow}>
                                                    <strong className="tabular">{left}</strong>
                                                    <span className="small muted">{name}</span>
                                                    <strong className="tabular">{right}</strong>
                                                </div>
                                            ))}
                                        </div>

                                        {data.together.games > 0 && (
                                            <Card className="spread">
                                                <span>
                                                    <Icon name="users" size={16} />
                                                    {t('rivalry.together')}
                                                    <span
                                                        className="small muted"
                                                        style={{ display: 'block' }}
                                                    >
                                                        {t('rivalry.togetherHint')}
                                                    </span>
                                                </span>
                                                <strong className="tabular">
                                                    {data.together.wins}-{data.together.losses}
                                                    {data.together.draws
                                                        ? `-${data.together.draws}`
                                                        : ''}
                                                </strong>
                                            </Card>
                                        )}

                                        <p className="small muted">
                                            {data.firstMeeting &&
                                                `${t('rivalry.first')}: ${formatDate(data.firstMeeting)} · ${t('rivalry.last')}: ${formatDate(data.lastMeeting)}`}
                                        </p>
                                    </div>
                                )}

                                {tab === 'breakdown' && (
                                    <div className="stack-lg">
                                        {data.byLeaderboard.length > 1 && (
                                            <Section title={t('place.leaderboards')}>
                                                <RecordRows
                                                    rows={data.byLeaderboard}
                                                    a={pa}
                                                    b={pb}
                                                />
                                            </Section>
                                        )}
                                        {Object.entries(data.byGameValue)
                                            .filter(([, rows]) => rows.length)
                                            .map(([key, rows]) => (
                                                <Section
                                                    key={key}
                                                    title={label(field(key)?.label) || key}
                                                >
                                                    <RecordRows
                                                        rows={rows}
                                                        a={pa}
                                                        b={pb}
                                                        field={field(key)}
                                                    />
                                                </Section>
                                            ))}
                                        {[
                                            [pa, data.aPicks],
                                            [pb, data.bPicks],
                                        ].map(([player, picks]) =>
                                            Object.entries(picks)
                                                .filter(([, rows]) => rows.length)
                                                .map(([key, rows]) => (
                                                    <Section
                                                        key={`${player.id}-${key}`}
                                                        title={`${player.firstName} · ${label(field(key)?.label) || key}`}
                                                    >
                                                        <RecordRows
                                                            rows={rows}
                                                            a={pa}
                                                            b={pb}
                                                            field={field(key)}
                                                        />
                                                    </Section>
                                                ))
                                        )}
                                    </div>
                                )}

                                {tab === 'history' && (
                                    <div className="stack">
                                        {data.recentGames.map((game) => (
                                            <GameCard key={game.id} game={game} showLeaderboard />
                                        ))}
                                        {data.recentGames.length === 0 && <Empty />}
                                    </div>
                                )}
                            </>
                        )}

                        <Section title={t('rivalry.switch')}>
                            <div className={dstyles.lineup} style={{ gap: 8 }}>
                                <PlayerSearch
                                    exclude={new Set([pa.id, pb.id])}
                                    onPick={(player) =>
                                        navigate(`/vs/${a}/${player.username}?${searchParams}`)
                                    }
                                />
                            </div>
                        </Section>
                    </div>
                );
            }}
        </Loadable>
    );
};

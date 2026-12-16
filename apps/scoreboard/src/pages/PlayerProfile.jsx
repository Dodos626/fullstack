import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import styles from './pages.module.css';
import dstyles from '../components/domain.module.css';
import {
    Avatar,
    ButtonLink,
    Card,
    Empty,
    Form,
    Loadable,
    Menu,
    Section,
    Tabs,
    useConfirm,
    useToast,
} from '../components/ui';
import { api } from '../api/client';
import { PageActions } from '../components/Layout';
import { useSearchParam } from '../hooks/useSearchParam';
import { Columns, Donut, Meter, Sparkline, SplitBar } from '../components/Charts';
import { GameCard } from '../components/GameCard';
import { FieldStats, StatTiles } from '../components/Stats';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useGames } from '../games/GamesContext';
import { PlayerForm } from '../forms/PlayerForm';
import { AccountSheet } from '../forms/AccountSheet';
import { Icon } from '../components/Icon';
import { Badges, RecentBadges } from '../components/Badges';

const streakText = (streak, t) => (streak ? `${streak.count}${t(`result.${streak.type}`)}` : '–');

const RivalCard = ({ title, icon, entry, username, tone }) => {
    const { t } = useI18n();

    if (!entry) {
        return null;
    }

    return (
        <Link
            to={`/vs/${username}/${entry.player.username}`}
            className={styles.rivalCard}
            data-tone={tone}
        >
            <span className={`small ${styles.rivalTitle}`}>
                <Icon name={icon} size={16} />
                {title}
            </span>
            <span className="row">
                <Avatar player={entry.player} />
                <strong className="ellipsis">{entry.player.firstName}</strong>
            </span>
            <span className="small tabular">
                {entry.wins}-{entry.losses}
                {entry.draws ? `-${entry.draws}` : ''} · {entry.games}{' '}
                {t('leaderboard.games').toLowerCase()}
            </span>
        </Link>
    );
};

const Overview = ({ data, onBadges }) => {
    const { t, label } = useI18n();
    const { getGame } = useGames();
    const { overall, insights, rivals, player } = data;
    const placementTotal = Object.values(insights.placements).reduce(
        (sum, value) => sum + value,
        0
    );

    return (
        <div className="stack-lg">
            <Card className={styles.overviewCard}>
                <Donut
                    value={overall.wins}
                    total={overall.games}
                    label={`${overall.winRate}%`}
                    sublabel={t('leaderboard.winRate')}
                />
                <div className="stack grow" style={{ gap: 6 }}>
                    <div className="spread small">
                        <span className="muted">{t('leaderboard.record')}</span>
                        <strong className="tabular">
                            {overall.wins}-{overall.losses}-{overall.draws}
                        </strong>
                    </div>
                    <SplitBar left={overall.wins} draws={overall.draws} right={overall.losses} />
                    <div className="spread small">
                        <span className="muted">{t('leaderboard.form')}</span>
                        <Form results={overall.form} />
                    </div>
                    <div className="spread small">
                        <span className="muted">{t('leaderboard.points')}</span>
                        <strong className="tabular">{overall.points}</strong>
                    </div>
                </div>
            </Card>

            <RecentBadges badges={data.badges} onMore={onBadges} />

            <StatTiles
                items={[
                    { label: t('leaderboard.games'), value: overall.games },
                    { label: t('leaderboard.streak'), value: streakText(overall.streak, t) },
                    { label: t('leaderboard.bestStreak'), value: overall.bestWinStreak },
                    { label: t('stats.worstStreak'), value: insights.longestLosingStreak },
                    { label: t('stats.daysPlayed'), value: insights.daysPlayed },
                    ...(insights.averagePlacement !== null
                        ? [{ label: t('stats.avgPlace'), value: insights.averagePlacement }]
                        : []),
                ]}
            />

            {(rivals.nemesis || rivals.favouriteOpponent || rivals.mostPlayed) && (
                <Section title={t('stats.rivals')}>
                    <div className={styles.rivalGrid}>
                        <RivalCard
                            title={t('stats.nemesis')}
                            icon="skull"
                            entry={rivals.nemesis}
                            username={player.username}
                            tone="danger"
                        />
                        <RivalCard
                            title={t('stats.favourite')}
                            icon="target"
                            entry={rivals.favouriteOpponent}
                            username={player.username}
                            tone="success"
                        />
                        <RivalCard
                            title={t('stats.mostPlayed')}
                            icon="swords"
                            entry={rivals.mostPlayed}
                            username={player.username}
                        />
                    </div>
                </Section>
            )}

            {insights.pointsTimeline.length > 1 && (
                <Section title={t('stats.pointsOverTime')}>
                    <Card>
                        <Sparkline points={insights.pointsTimeline} />
                    </Card>
                </Section>
            )}

            <Section title={t('stats.activity')}>
                <Card>
                    <Columns
                        data={insights.monthly}
                        value={(entry) => entry.games}
                        label={(entry) => entry.month.slice(5)}
                    />
                </Card>
            </Section>

            <Section title={t('stats.byType')}>
                <Card className="stack">
                    {Object.entries(insights.byShape).map(([shape, entry]) => (
                        <Meter
                            key={shape}
                            label={`${t(`shape.${shape}`)} · ${entry.wins}/${entry.games}`}
                            value={entry.winRate}
                        />
                    ))}
                    {Object.keys(insights.byGameType).length > 1 &&
                        Object.entries(insights.byGameType).map(([gameType, entry]) => (
                            <Meter
                                key={gameType}
                                label={`${label(getGame(gameType)?.name)} · ${entry.wins}/${entry.games}`}
                                value={entry.winRate}
                            />
                        ))}
                </Card>
            </Section>

            {insights.byPodSize.length > 0 && (
                <Section title={t('stats.podSize')}>
                    <Card className="stack">
                        <p className="small muted">{t('stats.podHint')}</p>
                        {insights.byPodSize.map((pod) => (
                            <Meter
                                key={pod.size}
                                label={`${t('stats.players', { n: pod.size })} · ${pod.wins}/${pod.games} · ${t('stats.avgPlaceShort')} ${pod.averagePlacement}`}
                                value={pod.winRate}
                                expected={pod.expectedWinRate}
                            />
                        ))}
                    </Card>
                </Section>
            )}

            {placementTotal > 0 && (
                <Section title={t('stats.finishes')}>
                    <Card>
                        <Columns
                            data={Object.entries(insights.placements).map(([place, count]) => ({
                                place,
                                count,
                            }))}
                            value={(entry) => entry.count}
                            label={(entry) => `#${entry.place}`}
                        />
                    </Card>
                </Section>
            )}
        </div>
    );
};

export const PlayerProfile = () => {
    const { username } = useParams();
    const { t } = useI18n();
    const { canEdit, isAdmin, canManage } = useAuth();
    const confirm = useConfirm();
    const toast = useToast();
    const { games } = useGames();
    const navigate = useNavigate();
    const state = useApi(`/scoreboard/players/${username}`);
    const [tab, setTab] = useSearchParam('tab', 'overview');
    const [sheet, setSheet] = useState(null);

    return (
        <Loadable state={state}>
            {(data) => {
                const { player, overall } = data;
                const allFields = games.flatMap((game) => [
                    ...game.gameFields,
                    ...game.participantFields,
                ]);

                return (
                    <div className="stack-lg">
                        <PageActions>
                            <Menu
                                items={[
                                    {
                                        label: t('summary.open'),
                                        icon: 'sparkles',
                                        hidden: !overall,
                                        to: `/players/${player.username}/summary`,
                                    },
                                    {
                                        label: t('common.edit'),
                                        icon: 'edit',
                                        hidden: !canManage(player),
                                        onClick: () => setSheet('edit'),
                                    },
                                    {
                                        label: t('player.account'),
                                        icon: 'lock',
                                        hidden: !isAdmin,
                                        onClick: () => setSheet('account'),
                                    },
                                    {
                                        label: t('common.delete'),
                                        icon: 'trash',
                                        danger: true,
                                        hidden:
                                            !canManage(player) ||
                                            Boolean(overall) ||
                                            player.hasAccount,
                                        onClick: async () => {
                                            if (
                                                await confirm({
                                                    title: t('player.deleteTitle'),
                                                    body: t('common.confirmDelete'),
                                                    confirmLabel: t('common.delete'),
                                                    danger: true,
                                                })
                                            ) {
                                                try {
                                                    await api.delete(
                                                        `/scoreboard/players/${player.id}`
                                                    );
                                                    toast(t('player.deleted'));
                                                    navigate('/players', { replace: true });
                                                } catch (error) {
                                                    toast(error.message);
                                                }
                                            }
                                        },
                                    },
                                ]}
                            />
                        </PageActions>
                        <header className={styles.profileHead}>
                            <Avatar player={player} size="large" />
                            <div className="grow">
                                <h1 className="ellipsis">{player.displayName}</h1>
                                <span className="muted">@{player.username}</span>
                                {canEdit && (
                                    <span className="small muted" style={{ display: 'block' }}>
                                        {player.hasAccount
                                            ? t('player.hasLogin')
                                            : t('player.noLogin')}
                                    </span>
                                )}
                            </div>
                        </header>

                        <div className={styles.controls}>
                            <ButtonLink to={`/vs/${player.username}`} variant="primary">
                                <Icon name="swords" size={20} />
                                {t('rivalry.compare')}
                            </ButtonLink>
                            {overall && (
                                <ButtonLink to={`/players/${player.username}/summary`}>
                                    <Icon name="sparkles" size={20} />
                                    {t('summary.open')}
                                </ButtonLink>
                            )}
                        </div>

                        {!overall ? (
                            <Empty icon="dice">{t('quick.noGamesYet')}</Empty>
                        ) : (
                            <>
                                <Tabs
                                    value={tab}
                                    onChange={setTab}
                                    tabs={[
                                        { id: 'overview', label: t('player.overall') },
                                        { id: 'leaderboards', label: t('player.leaderboards') },
                                        { id: 'h2h', label: t('player.headToHead') },
                                        { id: 'badges', label: t('badges.title') },
                                        { id: 'stats', label: t('player.stats') },
                                        { id: 'recent', label: t('player.recent') },
                                    ]}
                                />

                                {tab === 'overview' && (
                                    <Overview data={data} onBadges={() => setTab('badges')} />
                                )}

                                {tab === 'badges' && <Badges badges={data.badges} />}

                                {tab === 'leaderboards' && (
                                    <div className={dstyles.list}>
                                        {data.leaderboards.map((entry) => (
                                            <Link
                                                key={entry.leaderboard.id}
                                                to={`/${entry.leaderboard.slug}`}
                                                className={dstyles.listItem}
                                            >
                                                <span className="grow">
                                                    <strong
                                                        className="ellipsis"
                                                        style={{ display: 'block' }}
                                                    >
                                                        {entry.leaderboard.name}
                                                    </strong>
                                                    <span className="small muted tabular">
                                                        {entry.wins}-{entry.losses}-{entry.draws} ·{' '}
                                                        {entry.winRate}%
                                                    </span>
                                                </span>
                                                <span style={{ textAlign: 'right' }}>
                                                    <strong
                                                        className="tabular"
                                                        style={{ color: 'var(--accent-text)' }}
                                                    >
                                                        {entry.rank
                                                            ? t('player.rankOf', {
                                                                  rank: entry.rank,
                                                                  of: entry.of,
                                                              })
                                                            : '–'}
                                                    </strong>
                                                    <span
                                                        className="small muted tabular"
                                                        style={{ display: 'block' }}
                                                    >
                                                        {entry.points} {t('leaderboard.points')}
                                                    </span>
                                                </span>
                                            </Link>
                                        ))}
                                    </div>
                                )}

                                {tab === 'h2h' &&
                                    (data.headToHead.length ? (
                                        <div className={dstyles.list}>
                                            {data.headToHead.map((record) => (
                                                <Link
                                                    key={record.playerId}
                                                    to={`/vs/${player.username}/${record.player?.username}`}
                                                    className={dstyles.listItem}
                                                >
                                                    <Avatar player={record.player} />
                                                    <span className="grow">
                                                        <strong
                                                            className="ellipsis"
                                                            style={{ display: 'block' }}
                                                        >
                                                            {record.player?.displayName}
                                                        </strong>
                                                        <span
                                                            style={{
                                                                display: 'block',
                                                                marginTop: 6,
                                                            }}
                                                        >
                                                            <SplitBar
                                                                left={record.wins}
                                                                draws={record.draws}
                                                                right={record.losses}
                                                                height={6}
                                                            />
                                                        </span>
                                                    </span>
                                                    <span
                                                        className="tabular"
                                                        style={{ textAlign: 'right' }}
                                                    >
                                                        <strong>
                                                            {record.wins}-{record.losses}
                                                            {record.draws ? `-${record.draws}` : ''}
                                                        </strong>
                                                        <span
                                                            className="small muted"
                                                            style={{ display: 'block' }}
                                                        >
                                                            {record.games}{' '}
                                                            {t('leaderboard.games').toLowerCase()}
                                                        </span>
                                                    </span>
                                                </Link>
                                            ))}
                                        </div>
                                    ) : (
                                        <Empty>{t('player.noGames')}</Empty>
                                    ))}

                                {tab === 'stats' && (
                                    <FieldStats stats={data.stats} fields={allFields} />
                                )}

                                {tab === 'recent' && (
                                    <div className="stack">
                                        {data.recentGames.map((game) => (
                                            <GameCard key={game.id} game={game} showLeaderboard />
                                        ))}
                                    </div>
                                )}
                            </>
                        )}

                        {canEdit && (
                            <>
                                <PlayerForm
                                    open={sheet === 'edit'}
                                    player={player}
                                    onClose={() => setSheet(null)}
                                    onSaved={(next) =>
                                        next.username !== username &&
                                        navigate(`/players/${next.username}`, { replace: true })
                                    }
                                />
                                {isAdmin && (
                                    <AccountSheet
                                        open={sheet === 'account'}
                                        player={player}
                                        onClose={() => setSheet(null)}
                                    />
                                )}
                            </>
                        )}
                    </div>
                );
            }}
        </Loadable>
    );
};

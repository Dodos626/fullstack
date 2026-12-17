import { useState } from 'react';
import styles from './pages.module.css';
import dstyles from '../components/domain.module.css';
import {
    Badge,
    Button,
    ButtonLink,
    Card,
    Chip,
    ChipRow,
    Empty,
    Loadable,
    Menu,
    Section,
    useToast,
} from '../components/ui';
import { GameCard } from '../components/GameCard';
import { Icon } from '../components/Icon';
import { PageActions } from '../components/Layout';
import { useI18n } from '../i18n/I18nContext';
import { useSearchParam } from '../hooks/useSearchParam';
import { useAuth } from '../auth/AuthContext';
import { useGames } from '../games/GamesContext';
import { useActions } from '../actions/ActionsContext';
import { getPresentation, logoFor } from '../games/presentation';
import { GameMark } from '../components/GameMark';
import { ClubForm } from '../forms/ClubForm';
import { useTitle } from '../hooks/useTitle';
import { api } from '../api/client';
import { Welcome } from './Account';
import { ChallengeCard } from '../components/Challenges';
import cstyles from '../components/Challenges.module.css';
import { useApi } from '../hooks/useApi';

const TONIGHT_HOURS = 12;
const HOME_LIVE = 3;
const PRESETS = [
    { key: 'commander', gameType: 'mtg', format: 'commander', name: 'MTG Commander' },
    { key: 'mtgDuel', gameType: 'mtg', format: 'duel', name: 'MTG 1v1' },
    { key: 'fab', gameType: 'fab', format: 'cc', name: 'FaB Classic Constructed' },
    { key: 'ti4', gameType: 'ti4', format: 'standard', name: 'Twilight Imperium' },
    { key: 'dune', gameType: 'dune', format: 'uprising', name: 'Dune: Imperium – Uprising' },
    { key: 'catan', gameType: 'catan', format: 'standard', name: 'Catan' },
    { key: 'boardgames', gameType: 'boardgame', format: 'competitive', name: 'Board games' },
];

// First run: one tap creates a ready-to-use leaderboard with the format's default points.
const Presets = ({ onCustom }) => {
    const { t } = useI18n();
    const { games } = useGames();
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const available = PRESETS.filter((preset) =>
        games
            .find((game) => game.id === preset.gameType)
            ?.formats.some((format) => format.id === preset.format && !format.legacy)
    );

    const create = async ({ key, ...body }) => {
        setBusy(true);
        try {
            await api.post('/scoreboard/leaderboards', { ...body, tags: [body.gameType] });
            toast(t('home.presetCreated', { name: t(`home.presets.${key}`) }));
        } catch (error) {
            toast.error(error);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card className="stack">
            <h2>{t('home.firstRun')}</h2>
            <p className="small muted">{t('home.firstRunHint')}</p>
            <div className={styles.quickAdd}>
                {available.map((preset) => (
                    <button
                        key={preset.key}
                        type="button"
                        className={styles.quickAddItem}
                        disabled={busy}
                        onClick={() => create(preset)}
                    >
                        <GameMark gameType={preset.gameType} size={20} />
                        {t(`home.presets.${preset.key}`)}
                    </button>
                ))}
                <button
                    type="button"
                    className={styles.quickAddItem}
                    disabled={busy}
                    onClick={onCustom}
                >
                    <Icon name="plus" />
                    {t('home.customLeaderboard')}
                </button>
            </div>
        </Card>
    );
};

const LeaderboardCard = ({ leaderboard }) => {
    const { t, label, relative } = useI18n();
    const { getGame, getFormat } = useGames();
    const presentation = getPresentation(leaderboard.gameType);
    const game = getGame(leaderboard.gameType);
    const format = getFormat(leaderboard.gameType, leaderboard.format);
    const logo = logoFor(leaderboard.gameType, leaderboard.format);

    return (
        <Card to={`/${leaderboard.slug}`} className={styles.lbCard} data-tour="leaderboardCard">
            {logo ? (
                <span className={styles.lbLogo} aria-hidden="true">
                    <GameMark
                        gameType={leaderboard.gameType}
                        format={leaderboard.format}
                        variant="logo"
                        size={38}
                    />
                </span>
            ) : (
                <span
                    className={styles.lbIcon}
                    style={{ color: presentation.accent }}
                    aria-hidden="true"
                >
                    <Icon name={presentation.icon} size={24} />
                </span>
            )}
            <span className="grow">
                <strong className="ellipsis" style={{ display: 'block' }}>
                    {leaderboard.name}
                    {!leaderboard.active && (
                        <span className="small muted"> · {t('common.inactive')}</span>
                    )}
                </strong>
                <span className="small muted">
                    {label(game?.shortName || game?.name)} · {label(format?.name)}
                    {leaderboard.lastPlayedAt ? ` · ${relative(leaderboard.lastPlayedAt)}` : ''}
                </span>
            </span>
            <span className={styles.lbCount}>
                <strong>{leaderboard.gameCount}</strong>
                {t('leaderboard.games').toLowerCase()}
            </span>
        </Card>
    );
};

// Club challenges running now (or starting soon), with the viewer's own progress.
const ActiveChallenges = () => {
    const { t } = useI18n();
    const { me } = useAuth();
    const state = useApi('/scoreboard/challenges', { playerId: me?.player?.id });
    const challenges = state.data || [];

    if (!challenges.length) {
        return null;
    }

    return (
        <Section title={t('challenges.title')}>
            <div className={cstyles.cards}>
                {challenges.map((challenge) => (
                    <ChallengeCard key={challenge.id} challenge={challenge} />
                ))}
            </div>
        </Section>
    );
};

// Tonight's tables: one card per leaderboard + lineup played in the last few hours.
// Tapping one opens the record sheet with the same players and decks, so a rematch
// is: card, winner, Save.
const Tonight = ({ games, leaderboards }) => {
    const { t, relative } = useI18n();
    const { openRecord } = useActions();
    const [since] = useState(() => Date.now() - TONIGHT_HOURS * 3600 * 1000);
    const seen = new Set();
    const tables = games.filter((game) => {
        const leaderboard = leaderboards.find((entry) => entry.id === game.leaderboardId);
        if (!leaderboard?.active || game.tournamentId || new Date(game.playedAt) < since) {
            return false;
        }
        const key = `${game.leaderboardId}:${game.participants
            .map((entry) => entry.playerId)
            .sort((a, b) => a - b)
            .join(',')}`;
        if (seen.has(key)) {
            return false;
        }
        seen.add(key);
        return true;
    });

    if (!tables.length) {
        return null;
    }

    return (
        <Section title={t('home.tonight')}>
            <div className={styles.tonight} data-tour="tonight">
                {tables.map((game) => {
                    return (
                        <button
                            key={game.id}
                            type="button"
                            className={styles.tonightCard}
                            onClick={() => openRecord({ rematch: game })}
                        >
                            <span className="row small muted" style={{ gap: 6 }}>
                                <GameMark gameType={game.leaderboard?.gameType} size={16} />
                                <span className="ellipsis">{game.leaderboard?.name}</span>
                            </span>
                            <strong className={styles.tonightNames}>
                                {game.participants
                                    .map(
                                        (entry) =>
                                            entry.player?.firstName || entry.player?.displayName
                                    )
                                    .join(', ')}
                            </strong>
                            <span className={styles.tonightAction}>
                                <Icon name="repeat" size={16} />
                                {t('quick.rematch')}
                                <span className="muted"> · {relative(game.playedAt)}</span>
                            </span>
                        </button>
                    );
                })}
            </div>
        </Section>
    );
};

export const Home = () => {
    const { t, label } = useI18n();
    const { canEdit, isAdmin, isLoggedIn, loading } = useAuth();
    const { games } = useGames();
    const { club: state, openNew } = useActions();
    const [editing, setEditing] = useState(false);
    const [gameType, setGameType] = useSearchParam('game', 'all');
    const [liveParam, setLiveParam] = useSearchParam('live', '');
    const showAllLive = liveParam === 'all';
    useTitle(state.data?.club.name || '');

    return (
        <Loadable state={state}>
            {(data) => {
                const types = games.filter((game) =>
                    data.leaderboards.some((entry) => entry.gameType === game.id)
                );
                const shown = data.leaderboards.filter(
                    (entry) => gameType === 'all' || entry.gameType === gameType
                );

                return (
                    <div className="stack-lg">
                        {canEdit && (
                            <PageActions>
                                <Menu
                                    items={[
                                        {
                                            label: t('leaderboard.newTournament'),
                                            icon: 'swords',
                                            onClick: () => openNew('tournament'),
                                        },
                                        {
                                            label: t('player.new'),
                                            icon: 'userPlus',
                                            onClick: () => openNew('player'),
                                        },
                                        {
                                            label: t('place.newLeaderboard'),
                                            icon: 'plus',
                                            hidden: !isAdmin,
                                            onClick: () => openNew('leaderboard'),
                                        },
                                        {
                                            label: t('place.editPlace'),
                                            icon: 'edit',
                                            hidden: !isAdmin,
                                            onClick: () => setEditing(true),
                                        },
                                    ]}
                                />
                            </PageActions>
                        )}
                        <header className={styles.heroCompact}>
                            <h1>{data.club.name}</h1>
                            {data.club.location && (
                                <span className={styles.heroMeta}>
                                    <span>
                                        <Icon name="pin" size={16} />
                                        {data.club.location}
                                    </span>
                                </span>
                            )}
                        </header>

                        {!loading && !isLoggedIn && <Welcome compact />}

                        {data.tournaments.length > 0 && (
                            <Section title={t('place.live')}>
                                {(showAllLive
                                    ? data.tournaments
                                    : data.tournaments.slice(0, HOME_LIVE)
                                ).map((tournament) => (
                                    <Card
                                        key={tournament.id}
                                        to={`/tournaments/${tournament.id}`}
                                        className={styles.liveCard}
                                    >
                                        <span className="grow">
                                            <strong
                                                className="ellipsis"
                                                style={{ display: 'block' }}
                                            >
                                                {tournament.name}
                                            </strong>
                                            <span className="small muted">
                                                {tournament.leaderboard.name}
                                                {tournament.currentRound > 0 &&
                                                    ` · ${t('tournament.round', { n: tournament.currentRound })}`}
                                            </span>
                                        </span>
                                        <Badge live={tournament.status === 'live'}>
                                            {t(`tournament.status.${tournament.status}`)}
                                        </Badge>
                                    </Card>
                                ))}
                                {data.tournaments.length > HOME_LIVE && (
                                    <Button
                                        variant="ghost"
                                        onClick={() => setLiveParam(showAllLive ? '' : 'all')}
                                    >
                                        <Icon name={showAllLive ? 'up' : 'down'} />
                                        {showAllLive
                                            ? t('home.fewerLive')
                                            : t('home.moreLive', {
                                                  n: data.tournaments.length - HOME_LIVE,
                                              })}
                                    </Button>
                                )}
                            </Section>
                        )}

                        {canEdit && (
                            <Tonight games={data.recentGames} leaderboards={data.leaderboards} />
                        )}

                        <ActiveChallenges />

                        <div className={styles.split}>
                            <Section title={t('place.leaderboards')}>
                                {types.length > 1 && (
                                    <ChipRow>
                                        <Chip
                                            active={gameType === 'all'}
                                            aria-pressed={gameType === 'all'}
                                            onClick={() => setGameType('all')}
                                        >
                                            {t('common.all')}
                                        </Chip>
                                        {types.map((game) => (
                                            <Chip
                                                key={game.id}
                                                active={gameType === game.id}
                                                aria-pressed={gameType === game.id}
                                                onClick={() => setGameType(game.id)}
                                            >
                                                <GameMark gameType={game.id} size={16} />
                                                {label(game.shortName || game.name)}
                                            </Chip>
                                        ))}
                                    </ChipRow>
                                )}
                                {data.leaderboards.length === 0 && isAdmin ? (
                                    <Presets onCustom={() => openNew('leaderboard')} />
                                ) : shown.length === 0 ? (
                                    <Empty
                                        icon="trophy"
                                        action={
                                            isAdmin && (
                                                <Button
                                                    variant="primary"
                                                    onClick={() => openNew('leaderboard')}
                                                >
                                                    <Icon name="plus" />
                                                    {t('place.newLeaderboard')}
                                                </Button>
                                            )
                                        }
                                    >
                                        {t('place.noLeaderboards')}
                                    </Empty>
                                ) : (
                                    <div className="stack">
                                        {shown.map((leaderboard) => (
                                            <LeaderboardCard
                                                key={leaderboard.id}
                                                leaderboard={leaderboard}
                                            />
                                        ))}
                                    </div>
                                )}
                                {data.leaderboards.length > 1 && (
                                    <ButtonLink to="/combined" block>
                                        <Icon name="layers" size={20} />
                                        {t('place.combinedTitle')}
                                    </ButtonLink>
                                )}
                            </Section>

                            {data.recentGames.length > 0 && (
                                <Section title={t('place.recent')}>
                                    <div className={dstyles.lineup} style={{ gap: 10 }}>
                                        {data.recentGames.map((game) => (
                                            <GameCard key={game.id} game={game} showLeaderboard />
                                        ))}
                                    </div>
                                </Section>
                            )}
                        </div>

                        {data.club.description && (
                            <p className="small muted">{data.club.description}</p>
                        )}

                        {isAdmin && (
                            <ClubForm
                                open={editing}
                                club={data.club}
                                onClose={() => setEditing(false)}
                            />
                        )}
                    </div>
                );
            }}
        </Loadable>
    );
};

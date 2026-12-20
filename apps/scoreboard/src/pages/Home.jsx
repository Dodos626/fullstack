import { useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './pages.module.css';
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
} from '../components/ui';
import { PageActions } from '../components/Layout';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useActions } from '../actions/ActionsContext';
import { ClubForm } from '../forms/ClubForm';
import { useTitle } from '../hooks/useTitle';
import { useGames } from '../games/GamesContext';
import { GameMark } from '../components/GameMark';
import { useSearchParam } from '../hooks/useSearchParam';
import { CalendarLink, SignupButton } from '../components/SignupPanel';
import { PlayerOfMonth } from '../components/PlayerOfMonth';

const HOME_LIVE = 3;

// A tournament coming up: when, what, how many signed up, and Join / Leave.
// The list refreshes on its own after Join / Leave (every view reloads after a change).
const UpcomingCard = ({ event }) => {
    const { t, formatDate } = useI18n();
    const [busy, setBusy] = useState(false);
    return (
        <Card className="stack" style={{ gap: 8 }}>
            <Link to={`/tournaments/${event.id}`} className="spread" style={{ color: 'inherit' }}>
                <span className="grow" style={{ minWidth: 0 }}>
                    <strong className="ellipsis" style={{ display: 'block' }}>
                        {event.name}
                    </strong>
                    <span className="small muted">
                        {formatDate(event.startsAt, {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                        })}
                        {' · '}
                        {event.leaderboard.name}
                    </span>
                </span>
                <GameMark gameType={event.leaderboard.gameType} size={24} />
            </Link>
            <span className="small">
                {t('signup.signedUp', { n: event.entrants })}
                {event.signup.entered ? ` · ${t('signup.youreIn')}` : ''}
                {!event.signup.open ? ` · ${t('signup.closedShort')}` : ''}
            </span>
            {event.signup.open && (
                <div className="row-wrap" style={{ alignItems: 'center' }}>
                    <SignupButton
                        tournamentId={event.id}
                        signup={event.signup}
                        busy={busy}
                        setBusy={setBusy}
                    />
                    <CalendarLink tournamentId={event.id} />
                </div>
            )}
        </Card>
    );
};

const LeaderboardCard = ({ leaderboard }) => {
    const { t, label } = useI18n();
    const { getFormat } = useGames();
    const format = getFormat(leaderboard.gameType, leaderboard.format);
    return (
        <Card to={`/${leaderboard.slug}`} className={styles.lbCard} data-tour="leaderboardCard">
            <GameMark
                gameType={leaderboard.gameType}
                format={leaderboard.format}
                variant="logo"
                size={38}
            />
            <span className="grow">
                <strong className="ellipsis" style={{ display: 'block' }}>
                    {leaderboard.name}
                </strong>
                <span className="small muted">
                    {label(format?.name)}
                    {!leaderboard.active ? ` · ${t('common.inactive')}` : ''}
                </span>
                {leaderboard.mode === 'casual' && (
                    <span style={{ display: 'block' }}>
                        <Badge>{t('leaderboard.casual')}</Badge>
                    </span>
                )}
            </span>
        </Card>
    );
};

export const Home = () => {
    const { t, label } = useI18n();
    const { games } = useGames();
    const [gameType, setGameType] = useSearchParam('game', 'all');
    const [liveParam, setLiveParam] = useSearchParam('live', '');
    const showAllLive = liveParam === 'all';
    const { canEdit, isAdmin } = useAuth();
    const { club: state, openNew } = useActions();
    const [editing, setEditing] = useState(false);
    useTitle(state.data?.club.name || '');

    return (
        <Loadable state={state}>
            {(data) => {
                const live = data.tournaments
                    .filter((entry) => entry.status === 'live')
                    .sort(
                        (a, b) =>
                            Number(['player', 'bye'].includes(b.personal?.kind)) -
                            Number(['player', 'bye'].includes(a.personal?.kind))
                    );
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
                        </header>
                        {live.length > 0 && (
                            <Section title={t('place.live')}>
                                <div data-tour="homeLive">
                                    {(showAllLive ? live : live.slice(0, HOME_LIVE)).map(
                                        (tournament) => (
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
                                                    {tournament.personal?.kind === 'player' && (
                                                        <span
                                                            className="stack"
                                                            style={{ gap: 4, marginTop: 8 }}
                                                        >
                                                            <strong className="small">
                                                                {t('decks.yourTable', {
                                                                    n:
                                                                        tournament.personal.table ??
                                                                        '–',
                                                                    names: tournament.personal.opponents.join(
                                                                        ', '
                                                                    ),
                                                                })}
                                                            </strong>
                                                            <span className="small">
                                                                {t(
                                                                    `decks.tableState.${tournament.personal.state}`
                                                                )}
                                                            </span>
                                                        </span>
                                                    )}
                                                    {['organiser', 'bye'].includes(
                                                        tournament.personal?.kind
                                                    ) && (
                                                        <strong
                                                            className="small"
                                                            style={{
                                                                display: 'block',
                                                                marginTop: 8,
                                                            }}
                                                        >
                                                            {t(
                                                                tournament.personal.kind === 'bye'
                                                                    ? 'decks.byeRound'
                                                                    : 'decks.review'
                                                            )}
                                                        </strong>
                                                    )}
                                                </span>
                                                <Badge live>{t('tournament.status.live')}</Badge>
                                            </Card>
                                        )
                                    )}
                                    {live.length > HOME_LIVE && (
                                        <Button
                                            data-tour="homeMoreLive"
                                            block
                                            variant="ghost"
                                            onClick={() => setLiveParam(showAllLive ? '' : 'all')}
                                            aria-expanded={showAllLive}
                                            style={{ whiteSpace: 'normal' }}
                                        >
                                            {showAllLive
                                                ? t('home.fewerLive')
                                                : t('home.moreHappening', {
                                                      n: live.length - HOME_LIVE,
                                                  })}
                                        </Button>
                                    )}
                                </div>
                            </Section>
                        )}
                        {data.upcoming?.length > 0 && (
                            <Section title={t('signup.upcoming')}>
                                <div className="stack" data-tour="homeUpcoming">
                                    {data.upcoming.map((event) => (
                                        <UpcomingCard key={event.id} event={event} />
                                    ))}
                                </div>
                            </Section>
                        )}
                        <PlayerOfMonth />
                        <Section title={t('place.leaderboards')}>
                            <div className="stack" data-tour="homeLeaderboards">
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
                                {shown.length ? (
                                    <div className="stack">
                                        {shown.map((leaderboard) => (
                                            <LeaderboardCard
                                                key={leaderboard.id}
                                                leaderboard={leaderboard}
                                            />
                                        ))}
                                    </div>
                                ) : (
                                    <Empty
                                        icon="trophy"
                                        action={
                                            isAdmin && (
                                                <Button
                                                    variant="primary"
                                                    onClick={() => openNew('leaderboard')}
                                                >
                                                    {t('place.newLeaderboard')}
                                                </Button>
                                            )
                                        }
                                    >
                                        {t('place.noLeaderboards')}
                                    </Empty>
                                )}
                                {data.leaderboards.length > 1 && (
                                    <ButtonLink to="/combined" block>
                                        {t('place.combinedTitle')}
                                    </ButtonLink>
                                )}
                            </div>
                        </Section>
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

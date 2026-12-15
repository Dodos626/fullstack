import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
    Fab,
    Loadable,
    Section,
} from '../components/ui';
import { GameCard } from '../components/GameCard';
import { Icon } from '../components/Icon';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useGames } from '../games/GamesContext';
import { getPresentation } from '../games/presentation';
import { ClubForm } from '../forms/ClubForm';
import { LeaderboardForm } from '../forms/LeaderboardForm';
import { RecordGameSheet } from '../forms/RecordGameSheet';

const LeaderboardCard = ({ leaderboard }) => {
    const { t, label, relative } = useI18n();
    const { getGame, getFormat } = useGames();
    const presentation = getPresentation(leaderboard.gameType);
    const game = getGame(leaderboard.gameType);
    const format = getFormat(leaderboard.gameType, leaderboard.format);

    return (
        <Card to={`/${leaderboard.slug}`} className={styles.lbCard}>
            <span
                className={styles.lbIcon}
                style={{ color: presentation.accent }}
                aria-hidden="true"
            >
                <Icon name={presentation.icon} size={24} />
            </span>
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

export const Home = () => {
    const { t, label } = useI18n();
    const { canEdit } = useAuth();
    const { games } = useGames();
    const navigate = useNavigate();
    const state = useApi('/scoreboard/club');
    const [sheet, setSheet] = useState(null);
    const [rematch, setRematch] = useState(null);
    const [gameType, setGameType] = useState('all');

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
                        <header className={styles.hero}>
                            <div className="spread" style={{ alignItems: 'flex-start' }}>
                                <h1>{data.club.name}</h1>
                                {canEdit && (
                                    <Button
                                        size="small"
                                        variant="ghost"
                                        onClick={() => setSheet('club')}
                                        aria-label={t('common.edit')}
                                    >
                                        <Icon name="edit" size={18} />
                                    </Button>
                                )}
                            </div>
                            {data.club.location && (
                                <div className={styles.heroMeta}>
                                    <span>
                                        <Icon name="pin" size={16} />
                                        {data.club.location}
                                    </span>
                                </div>
                            )}
                            {data.club.description && (
                                <p className="muted">{data.club.description}</p>
                            )}
                        </header>

                        {data.tournaments.length > 0 && (
                            <Section title={t('place.live')}>
                                {data.tournaments.map((tournament) => (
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
                            </Section>
                        )}

                        <Section title={t('place.leaderboards')}>
                            {types.length > 1 && (
                                <ChipRow>
                                    <Chip
                                        active={gameType === 'all'}
                                        onClick={() => setGameType('all')}
                                    >
                                        {t('common.all')}
                                    </Chip>
                                    {types.map((game) => (
                                        <Chip
                                            key={game.id}
                                            active={gameType === game.id}
                                            onClick={() => setGameType(game.id)}
                                        >
                                            <Icon name={getPresentation(game.id).icon} size={16} />
                                            {label(game.shortName || game.name)}
                                        </Chip>
                                    ))}
                                </ChipRow>
                            )}
                            {shown.length === 0 ? (
                                <Empty
                                    icon="trophy"
                                    action={
                                        canEdit && (
                                            <Button
                                                variant="primary"
                                                onClick={() => setSheet('leaderboard')}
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
                            {canEdit && shown.length > 0 && (
                                <Button variant="ghost" onClick={() => setSheet('leaderboard')}>
                                    <Icon name="plus" />
                                    {t('place.newLeaderboard')}
                                </Button>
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

                        {canEdit && (
                            <>
                                {data.leaderboards.some((entry) => entry.active) && (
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
                                <ClubForm
                                    open={sheet === 'club'}
                                    club={data.club}
                                    onClose={() => setSheet(null)}
                                    onSaved={state.reload}
                                />
                                <LeaderboardForm
                                    open={sheet === 'leaderboard'}
                                    onClose={() => setSheet(null)}
                                    onSaved={(leaderboard) => navigate(`/${leaderboard.slug}`)}
                                />
                                <RecordGameSheet
                                    key={rematch?.id ?? 'new'}
                                    open={sheet === 'record'}
                                    leaderboards={data.leaderboards.filter((entry) => entry.active)}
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
                            </>
                        )}
                    </div>
                );
            }}
        </Loadable>
    );
};

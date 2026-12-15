import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import styles from './pages.module.css';
import dstyles from '../components/domain.module.css';
import { Avatar, Badge, Button, Card, Loadable, Section, useToast } from '../components/ui';
import { MetaValue } from '../components/MetaValue';
import { useApi } from '../hooks/useApi';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useGames } from '../games/GamesContext';
import { RecordGameSheet } from '../forms/RecordGameSheet';
import { Icon } from '../components/Icon';
import { ShareButton } from '../share/ShareButton';
import { gameResultImage } from '../share/images';

export const GameDetail = () => {
    const { id } = useParams();
    const { t, label, formatDate, language } = useI18n();
    const { canEdit } = useAuth();
    const { gameFields, participantFields } = useGames();
    const navigate = useNavigate();
    const toast = useToast();
    const state = useApi(`/scoreboard/games/${id}`);
    const [editing, setEditing] = useState(false);

    const remove = async () => {
        if (!window.confirm(t('common.confirmDelete'))) {
            return;
        }
        try {
            await api.delete(`/scoreboard/games/${id}`);
            toast(t('game.deleted'));
            navigate(-1);
        } catch (error) {
            toast(error.message);
        }
    };

    return (
        <Loadable state={state}>
            {(game) => {
                const leaderboard = game.leaderboard;
                const gFields = gameFields(leaderboard);
                const pFields = participantFields(leaderboard);

                return (
                    <div className="stack-lg">
                        <header className={styles.hero}>
                            <Link className="small muted" to={`/${leaderboard.slug}`}>
                                {leaderboard.name}
                            </Link>
                            <h1>{t(`shape.${game.shape}`)}</h1>
                            <div className={styles.heroMeta}>
                                <span>
                                    {formatDate(game.playedAt, {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                    })}
                                </span>
                                {game.status !== 'completed' && <Badge>{t('game.pending')}</Badge>}
                                {game.tournament && (
                                    <Link to={`/tournaments/${game.tournament.id}`}>
                                        <Icon name="trophy" size={16} />
                                        {game.tournament.name}
                                        {game.round
                                            ? ` · ${t('tournament.round', { n: game.round })}`
                                            : ''}
                                        {game.tableNumber
                                            ? ` · ${t('game.table')} ${game.tableNumber}`
                                            : ''}
                                    </Link>
                                )}
                            </div>
                        </header>

                        {gFields.some((field) => game.meta[field.key] !== undefined) && (
                            <Card className="stack">
                                {gFields
                                    .filter((field) => game.meta[field.key] !== undefined)
                                    .map((field) => (
                                        <div key={field.key} className="spread">
                                            <span className="muted">{label(field.label)}</span>
                                            <strong>
                                                <MetaValue
                                                    field={field}
                                                    value={game.meta[field.key]}
                                                />
                                            </strong>
                                        </div>
                                    ))}
                            </Card>
                        )}

                        <Section title={t('game.players')}>
                            <div className={dstyles.list}>
                                {game.participants.map((entry) => (
                                    <Link
                                        key={entry.playerId}
                                        to={`/players/${entry.player.username}`}
                                        className={dstyles.listItem}
                                    >
                                        <span
                                            className="tabular"
                                            style={{
                                                width: 28,
                                                textAlign: 'center',
                                                fontWeight: 800,
                                            }}
                                        >
                                            {game.shape === 'teams'
                                                ? `T${entry.team}`
                                                : game.shape === 'coop'
                                                  ? ''
                                                  : (entry.placement ?? '·')}
                                        </span>
                                        <Avatar player={entry.player} />
                                        <span className="grow">
                                            <strong
                                                className="ellipsis"
                                                style={{ display: 'block' }}
                                            >
                                                {entry.player.displayName}
                                            </strong>
                                            <span className="small muted">
                                                {pFields
                                                    .filter(
                                                        (field) =>
                                                            entry.meta[field.key] !== undefined
                                                    )
                                                    .map((field) => (
                                                        <span
                                                            key={field.key}
                                                            style={{ marginRight: 8 }}
                                                        >
                                                            <MetaValue
                                                                field={field}
                                                                value={entry.meta[field.key]}
                                                            />
                                                        </span>
                                                    ))}
                                            </span>
                                        </span>
                                        <span style={{ textAlign: 'right' }}>
                                            {entry.result && (
                                                <strong
                                                    className={
                                                        entry.result === 'win' ? dstyles.winner : ''
                                                    }
                                                >
                                                    {t(`result.${entry.result}`)}
                                                </strong>
                                            )}
                                            <span
                                                className="small muted tabular"
                                                style={{ display: 'block' }}
                                            >
                                                {entry.score !== null && entry.score !== undefined
                                                    ? `${entry.score} · `
                                                    : ''}
                                                {entry.points
                                                    ? t('game.points', { n: entry.points })
                                                    : ''}
                                            </span>
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </Section>

                        {game.notes && (
                            <Section title={t('common.notes')}>
                                <p>{game.notes}</p>
                            </Section>
                        )}

                        {game.status === 'completed' && (
                            <ShareButton
                                block
                                fileName={`${leaderboard.name}-${game.id}`}
                                text={game.meta?.title || leaderboard.name}
                                render={() =>
                                    gameResultImage(game, leaderboard, {
                                        language,
                                        subtitle: t(`shape.${game.shape}`),
                                    })
                                }
                            />
                        )}

                        {canEdit && (
                            <div className={styles.controls}>
                                <Button variant="primary" onClick={() => setEditing(true)}>
                                    {t('common.edit')}
                                </Button>
                                <Button variant="ghost" onClick={remove}>
                                    {t('common.delete')}
                                </Button>
                            </div>
                        )}

                        {canEdit && (
                            <RecordGameSheet
                                open={editing}
                                leaderboards={[leaderboard]}
                                placePlayers={game.participants.map((entry) => entry.player)}
                                game={game}
                                allowPending={Boolean(game.tournamentId)}
                                onClose={() => setEditing(false)}
                                onSaved={(next) => {
                                    setEditing(false);
                                    state.setData(next);
                                }}
                            />
                        )}
                    </div>
                );
            }}
        </Loadable>
    );
};

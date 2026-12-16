import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import styles from './pages.module.css';
import dstyles from '../components/domain.module.css';
import {
    Avatar,
    Badge,
    Button,
    Card,
    Loadable,
    Menu,
    Section,
    useConfirm,
    useToast,
} from '../components/ui';
import { PageActions } from '../components/Layout';
import { useActions, usePageLeaderboard } from '../actions/ActionsContext';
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
    const { canEdit, canManage } = useAuth();
    const { gameFields, participantFields } = useGames();
    const navigate = useNavigate();
    const toast = useToast();
    const confirm = useConfirm();
    const { openRecord, leaderboards } = useActions();
    const state = useApi(`/scoreboard/games/${id}`);
    const [editing, setEditing] = useState(false);
    usePageLeaderboard(state.data?.leaderboard.id);

    const remove = async () => {
        if (
            !(await confirm({
                title: t('game.deleteTitle'),
                body: t('common.confirmDelete'),
                confirmLabel: t('common.delete'),
                danger: true,
            }))
        ) {
            return;
        }
        try {
            await api.delete(`/scoreboard/games/${id}`);
            toast(t('game.deleted'));
            if (window.history.state?.idx > 0) {
                navigate(-1);
            } else {
                navigate(`/${state.data.leaderboard.slug}`, { replace: true });
            }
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
                // Tournament tables can also be changed by the organiser; the API decides.
                const mine = canManage(game) || (canEdit && Boolean(game.tournamentId));

                return (
                    <div className="stack-lg">
                        {canEdit && (
                            <PageActions>
                                <Menu
                                    items={[
                                        {
                                            label: t('quick.rematch'),
                                            icon: 'repeat',
                                            hidden:
                                                Boolean(game.tournamentId) ||
                                                !leaderboards.some(
                                                    (entry) =>
                                                        entry.id === leaderboard.id && entry.active
                                                ),
                                            onClick: () => openRecord({ rematch: game }),
                                        },
                                        {
                                            label: t('common.edit'),
                                            icon: 'edit',
                                            hidden: !mine,
                                            onClick: () => setEditing(true),
                                        },
                                        {
                                            label: t('common.delete'),
                                            icon: 'trash',
                                            danger: true,
                                            hidden: !mine,
                                            onClick: remove,
                                        },
                                    ]}
                                />
                            </PageActions>
                        )}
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
                                variant="primary"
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

                        {mine && game.status !== 'completed' && (
                            <Button variant="primary" block onClick={() => setEditing(true)}>
                                {t('structure.enterResult')}
                            </Button>
                        )}

                        {mine && (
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

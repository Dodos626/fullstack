import { useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './pages.module.css';
import dstyles from '../components/domain.module.css';
import { Badge, Button, Empty, Loadable, Section, Tabs } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';
import { ClubForm } from '../forms/ClubForm';
import { LeaderboardForm } from '../forms/LeaderboardForm';
import { useGames } from '../games/GamesContext';
import { getPresentation } from '../games/presentation';
import { Icon } from '../components/Icon';

const Audit = () => {
    const { t, formatDate } = useI18n();
    const [page, setPage] = useState(1);
    const state = useApi('/scoreboard/audit', { page, pageSize: 25 });

    return (
        <Loadable state={state}>
            {(data) =>
                data.entries.length === 0 ? (
                    <Empty>{t('manage.auditEmpty')}</Empty>
                ) : (
                    <div className="stack">
                        <div className={dstyles.list}>
                            {data.entries.map((entry) => (
                                <div key={entry.id} className={styles.auditItem}>
                                    <div className="spread">
                                        <strong className="ellipsis">
                                            {entry.summary || entry.entityType}
                                        </strong>
                                        <Badge>{entry.action}</Badge>
                                    </div>
                                    <span className="small muted">
                                        {entry.user || '—'} · {entry.entityType}
                                        {entry.entityType === 'game' &&
                                        entry.action !== 'delete' &&
                                        entry.entityId ? (
                                            <>
                                                {' · '}
                                                <Link to={`/games/${entry.entityId}`}>
                                                    #{entry.entityId}
                                                </Link>
                                            </>
                                        ) : (
                                            entry.entityId && ` #${entry.entityId}`
                                        )}{' '}
                                        ·{' '}
                                        {formatDate(entry.createdAt, {
                                            dateStyle: 'short',
                                            timeStyle: 'short',
                                        })}
                                    </span>
                                </div>
                            ))}
                        </div>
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

const Club = () => {
    const { t, label } = useI18n();
    const { getGame } = useGames();
    const state = useApi('/scoreboard/club');
    const [sheet, setSheet] = useState(null);

    return (
        <Loadable state={state}>
            {(data) => (
                <div className="stack">
                    <button
                        type="button"
                        className={`${dstyles.listItem} ${dstyles.list}`}
                        onClick={() => setSheet({ type: 'club' })}
                    >
                        <span className="grow">
                            <strong className="ellipsis" style={{ display: 'block' }}>
                                {data.club.name}
                            </strong>
                            <span className="small muted">{data.club.location}</span>
                        </span>
                        <Icon name="edit" />
                    </button>
                    <div className={dstyles.list}>
                        {data.leaderboards.map((leaderboard) => (
                            <button
                                key={leaderboard.id}
                                type="button"
                                className={dstyles.listItem}
                                onClick={() => setSheet({ type: 'leaderboard', leaderboard })}
                            >
                                <Icon
                                    name={getPresentation(leaderboard.gameType).icon}
                                    style={{ color: getPresentation(leaderboard.gameType).accent }}
                                />
                                <span className="grow">
                                    <strong className="ellipsis" style={{ display: 'block' }}>
                                        {leaderboard.name}
                                    </strong>
                                    <span className="small muted">
                                        {label(getGame(leaderboard.gameType)?.name)} · /
                                        {leaderboard.slug}
                                    </span>
                                </span>
                                <Badge>
                                    {leaderboard.active ? t('common.active') : t('common.inactive')}
                                </Badge>
                            </button>
                        ))}
                    </div>
                    <Button variant="primary" onClick={() => setSheet({ type: 'leaderboard' })}>
                        <Icon name="plus" />
                        {t('place.newLeaderboard')}
                    </Button>
                    <ClubForm
                        open={sheet?.type === 'club'}
                        club={data.club}
                        onClose={() => setSheet(null)}
                        onSaved={state.reload}
                    />
                    <LeaderboardForm
                        open={sheet?.type === 'leaderboard'}
                        leaderboard={sheet?.leaderboard}
                        onClose={() => setSheet(null)}
                        onSaved={state.reload}
                    />
                </div>
            )}
        </Loadable>
    );
};

export const Manage = () => {
    const { t } = useI18n();
    const [tab, setTab] = useState('club');

    return (
        <div className="stack-lg">
            <header className={styles.hero}>
                <h1>{t('manage.title')}</h1>
            </header>
            <Tabs
                value={tab}
                onChange={setTab}
                tabs={[
                    { id: 'club', label: t('manage.club') },
                    { id: 'audit', label: t('manage.audit') },
                ]}
            />
            <Section>{tab === 'club' ? <Club /> : <Audit />}</Section>
        </div>
    );
};

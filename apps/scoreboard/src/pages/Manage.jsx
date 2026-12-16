import { useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './pages.module.css';
import dstyles from '../components/domain.module.css';
import { Badge, Button, Empty, Loadable, Section, Tabs } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { useSearchParam } from '../hooks/useSearchParam';
import { useI18n } from '../i18n/I18nContext';
import { useActions } from '../actions/ActionsContext';
import { useAuth } from '../auth/AuthContext';
import { ClubForm } from '../forms/ClubForm';
import { LeaderboardForm } from '../forms/LeaderboardForm';
import { useGames } from '../games/GamesContext';
import { getPresentation } from '../games/presentation';
import { Icon } from '../components/Icon';

const Audit = () => {
    const { t, formatDate } = useI18n();
    const [pageParam, setPageParam] = useSearchParam('page', '1');
    const page = Math.max(1, Number(pageParam) || 1);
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
                                onClick={() => setPageParam(String(page - 1))}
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
                                onClick={() => setPageParam(String(page + 1))}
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

// Quick "add" actions for members, at the top of Manage (the sidebar has them on desktop).
const QuickAdd = () => {
    const { t } = useI18n();
    const { isAdmin } = useAuth();
    const { openNew, leaderboards } = useActions();
    const hasActive = leaderboards.some((entry) => entry.active);

    return (
        <div className={styles.quickAdd}>
            {hasActive && (
                <button
                    type="button"
                    className={styles.quickAddItem}
                    onClick={() => openNew('tournament')}
                >
                    <Icon name="swords" size={22} />
                    {t('leaderboard.newTournament')}
                </button>
            )}
            <button type="button" className={styles.quickAddItem} onClick={() => openNew('player')}>
                <Icon name="userPlus" size={22} />
                {t('player.new')}
            </button>
            {isAdmin && (
                <button
                    type="button"
                    className={styles.quickAddItem}
                    onClick={() => openNew('leaderboard')}
                >
                    <Icon name="trophy" size={22} />
                    {t('place.newLeaderboard')}
                </button>
            )}
        </div>
    );
};

const Club = () => {
    const { t, label } = useI18n();
    const { getGame } = useGames();
    const { club: state } = useActions();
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
                    <ClubForm
                        open={sheet?.type === 'club'}
                        club={data.club}
                        onClose={() => setSheet(null)}
                    />
                    <LeaderboardForm
                        open={sheet?.type === 'leaderboard'}
                        leaderboard={sheet?.leaderboard}
                        onClose={() => setSheet(null)}
                    />
                </div>
            )}
        </Loadable>
    );
};

// Logins at a glance: who can log in and whether they are a member or an admin.
const Logins = () => {
    const { t } = useI18n();
    const state = useApi('/scoreboard/players');

    return (
        <Loadable state={state}>
            {(players) => {
                const withLogin = players.filter((player) => player.hasAccount);
                return (
                    <div className="stack">
                        <p className="small muted">{t('roles.manageHint')}</p>
                        {withLogin.length === 0 ? (
                            <Empty icon="lock">{t('roles.none')}</Empty>
                        ) : (
                            <div className={dstyles.list}>
                                {withLogin.map((player) => (
                                    <Link
                                        key={player.id}
                                        to={`/players/${player.username}`}
                                        className={dstyles.listItem}
                                    >
                                        <span className="grow">
                                            <strong
                                                className="ellipsis"
                                                style={{ display: 'block' }}
                                            >
                                                {player.displayName}
                                            </strong>
                                            <span className="small muted">
                                                @{player.username}
                                                {player.account?.email
                                                    ? ` · ${player.account.email}`
                                                    : ''}
                                            </span>
                                        </span>
                                        <Badge>
                                            {t(`roles.${player.account?.role || 'scoreboard'}`)}
                                        </Badge>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>
                );
            }}
        </Loadable>
    );
};

export const Manage = () => {
    const { t } = useI18n();
    const { isAdmin } = useAuth();
    const [tab, setTab] = useSearchParam('tab', 'club');

    return (
        <div className="stack-lg">
            <header className={styles.hero}>
                <h1>{isAdmin ? t('manage.title') : t('manage.memberTitle')}</h1>
                {!isAdmin && <p className="small muted">{t('roles.memberHint')}</p>}
            </header>
            <QuickAdd />
            {isAdmin && (
                <>
                    <Tabs
                        value={tab}
                        onChange={setTab}
                        tabs={[
                            { id: 'club', label: t('manage.club') },
                            { id: 'logins', label: t('manage.accounts') },
                            { id: 'audit', label: t('manage.audit') },
                        ]}
                    />
                    <Section>
                        {tab === 'logins' ? <Logins /> : tab === 'audit' ? <Audit /> : <Club />}
                    </Section>
                </>
            )}
        </div>
    );
};

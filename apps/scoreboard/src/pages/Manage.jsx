import { useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './pages.module.css';
import dstyles from '../components/domain.module.css';
import { Badge, Button, Empty, Loadable, Section, Tabs } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { useSearchParam } from '../hooks/useSearchParam';
import { useI18n } from '../i18n/I18nContext';
import { useTitle } from '../hooks/useTitle';
import { useActions } from '../actions/ActionsContext';
import { useAuth } from '../auth/AuthContext';
import { ClubForm } from '../forms/ClubForm';
import { LeaderboardForm } from '../forms/LeaderboardForm';
import { useGames } from '../games/GamesContext';
import { GameMark } from '../components/GameMark';
import { Icon } from '../components/Icon';
import { ListRow } from '../components/ListRow';
import { Pager } from '../components/Pager';
import { ChallengeForm } from '../forms/ChallengeForm';
import { useChallengeScope, useChallengeTiming } from '../components/Challenges';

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
                        <Pager
                            page={page}
                            total={data.total}
                            pageSize={data.pageSize}
                            onPage={(next) => setPageParam(String(next))}
                        />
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
                    <ListRow
                        className={dstyles.list}
                        onClick={() => setSheet({ type: 'club' })}
                        title={data.club.name}
                        subtitle={data.club.location}
                        trailing={<Icon name="edit" />}
                    />
                    <div className={dstyles.list}>
                        {data.leaderboards.map((leaderboard) => (
                            <ListRow
                                key={leaderboard.id}
                                onClick={() => setSheet({ type: 'leaderboard', leaderboard })}
                                leading={<GameMark gameType={leaderboard.gameType} />}
                                title={leaderboard.name}
                                subtitle={`${label(getGame(leaderboard.gameType)?.name)} · /${leaderboard.slug}`}
                                trailing={
                                    <Badge>
                                        {leaderboard.active
                                            ? t('common.active')
                                            : t('common.inactive')}
                                    </Badge>
                                }
                            />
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

// Club challenges: every one, newest end date first; tap to edit.
const Challenges = () => {
    const { t } = useI18n();
    const { leaderboards } = useActions();
    const state = useApi('/scoreboard/challenges', { all: true });
    const [sheet, setSheet] = useState(null);
    const timing = useChallengeTiming();
    const scope = useChallengeScope();

    return (
        <div className="stack">
            <p className="small muted">{t('challenges.manageHint')}</p>
            <Button variant="primary" onClick={() => setSheet({})}>
                <Icon name="plus" />
                {t('challenges.new')}
            </Button>
            <Loadable state={state}>
                {(challenges) =>
                    challenges.length === 0 ? (
                        <Empty icon="target">{t('challenges.none')}</Empty>
                    ) : (
                        <div className={dstyles.list}>
                            {challenges.map((challenge) => (
                                <ListRow
                                    key={challenge.id}
                                    onClick={() => setSheet({ challenge })}
                                    leading={<Icon name="target" />}
                                    title={challenge.title}
                                    subtitle={`${t(`challenges.metric.${challenge.metric}.goal`, { n: challenge.target })} · ${scope(challenge)}`}
                                    trailing={<Badge>{timing(challenge)}</Badge>}
                                />
                            ))}
                        </div>
                    )
                }
            </Loadable>
            <ChallengeForm
                open={Boolean(sheet)}
                challenge={sheet?.challenge}
                leaderboards={leaderboards}
                onClose={() => setSheet(null)}
            />
        </div>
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
                                    <ListRow
                                        key={player.id}
                                        to={`/players/${player.username}`}
                                        title={player.displayName}
                                        subtitle={`@${player.username}${player.account?.email ? ` · ${player.account.email}` : ''}`}
                                        trailing={
                                            <Badge>
                                                {t(`roles.${player.account?.role || 'scoreboard'}`)}
                                            </Badge>
                                        }
                                    />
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
    useTitle(isAdmin ? t('manage.title') : t('manage.memberTitle'));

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
                        tour="manageTabs"
                        value={tab}
                        onChange={setTab}
                        tabs={[
                            { id: 'club', label: t('manage.club') },
                            { id: 'challenges', label: t('challenges.title') },
                            { id: 'logins', label: t('manage.accounts') },
                            { id: 'audit', label: t('manage.audit') },
                        ]}
                    />
                    <Section>
                        {tab === 'logins' ? (
                            <Logins />
                        ) : tab === 'audit' ? (
                            <Audit />
                        ) : tab === 'challenges' ? (
                            <Challenges />
                        ) : (
                            <Club />
                        )}
                    </Section>
                </>
            )}
        </div>
    );
};

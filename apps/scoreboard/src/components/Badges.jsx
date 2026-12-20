import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './Badges.module.css';
import { Icon } from './Icon';
import { Empty, Section } from './ui';
import { useI18n } from '../i18n/I18nContext';
import { firstNameOf } from '../games/players';

const GROUP_ICONS = {
    general: 'award',
    mtg: 'cards',
    fab: 'swords',
    boardgame: 'meeple',
    tournament: 'trophy',
};
const CELEBRATION_MS = 9000;

export const BadgeTile = ({ badge, locked = false }) => {
    const { t, formatDate } = useI18n();
    const target = badge.progress?.target;
    const percent = badge.progress
        ? Math.min(100, Math.round((badge.progress.value / badge.progress.target) * 100))
        : 0;
    const name = t(`badges.${badge.id}.name`);
    const tier = badge.tier ? t(`badges.tier.${badge.tier}`) : null;

    return (
        <article
            className={styles.tile}
            data-tier={badge.tier || 'plain'}
            data-locked={locked || undefined}
            aria-label={locked ? `${name} (${t('badges.locked')})` : name}
        >
            <span className={styles.medal}>
                <Icon name={locked ? 'lock' : badge.icon} size={24} />
            </span>
            <span className={styles.body}>
                <strong className={styles.name}>
                    {name}
                    {tier && <span className={styles.tier}>{tier}</span>}
                </strong>
                <span className={styles.desc}>
                    {t(`badges.${badge.id}.desc`, { target })}
                    {badge.context && <span className={styles.context}> · {badge.context}</span>}
                </span>
                {locked ? (
                    <span className={styles.progressRow}>
                        <span
                            className={styles.track}
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={target}
                            aria-valuenow={badge.progress.value}
                        >
                            <span className={styles.fill} style={{ width: `${percent}%` }} />
                        </span>
                        <span className="small tabular">
                            {t('badges.progress', { value: badge.progress.value, target })}
                        </span>
                    </span>
                ) : (
                    badge.earnedAt && (
                        <span className={styles.date}>
                            {t('badges.earnedOn', { date: formatDate(badge.earnedAt) })}
                        </span>
                    )
                )}
            </span>
        </article>
    );
};

// The few most recently earned badges, for the profile overview.
export const RecentBadges = ({ badges, limit = 3, onMore }) => {
    const { t } = useI18n();

    if (!badges?.earned?.length) {
        return null;
    }

    return (
        <Section
            title={t('badges.recent')}
            action={
                onMore && (
                    <button type="button" className={styles.more} onClick={onMore}>
                        {t('badges.all')}
                        <Icon name="next" size={16} />
                    </button>
                )
            }
        >
            <div className={styles.grid}>
                {badges.earned.slice(0, limit).map((badge) => (
                    <BadgeTile key={badge.id} badge={badge} />
                ))}
            </div>
        </Section>
    );
};

// Club challenges the player has completed.
const CompletedChallenges = ({ challenges }) => {
    const { t, formatDate } = useI18n();

    return (
        <Section
            title={
                <span className={styles.groupTitle}>
                    <Icon name="target" size={18} />
                    {t('challenges.completedTitle')}
                </span>
            }
        >
            <div className={styles.grid}>
                {challenges.map((challenge) => (
                    <Link
                        key={challenge.id}
                        to={`/challenges/${challenge.id}`}
                        className={styles.tile}
                        data-tier="plain"
                    >
                        <span className={styles.medal}>
                            <Icon name="target" size={24} />
                        </span>
                        <span className={styles.body}>
                            <strong className={styles.name}>{challenge.title}</strong>
                            <span className={styles.desc}>
                                {t(`challenges.metric.${challenge.metric}.goal`, {
                                    n: challenge.target,
                                })}
                            </span>
                            <span className={styles.date}>
                                {t('challenges.completedOn', {
                                    date: formatDate(challenge.completedAt),
                                })}
                            </span>
                        </span>
                    </Link>
                ))}
            </div>
        </Section>
    );
};

export const Badges = ({ badges, challenges = [] }) => {
    const { t } = useI18n();

    if (!badges) {
        return null;
    }

    const groups = badges.groups?.length ? badges.groups : ['general'];

    return (
        <div className="stack-lg">
            <p className={styles.summary}>
                <Icon name="award" size={20} />
                {t('badges.count', { n: badges.earned.length })}
            </p>

            {badges.next.length > 0 && (
                <Section title={t('badges.next')}>
                    <div className={styles.grid}>
                        {badges.next.map((badge) => (
                            <BadgeTile key={`${badge.id}-${badge.tier}`} badge={badge} locked />
                        ))}
                    </div>
                </Section>
            )}

            {badges.earned.length === 0 && <Empty icon="award">{t('badges.none')}</Empty>}

            {challenges.length > 0 && <CompletedChallenges challenges={challenges} />}

            {groups.map((group) => {
                const earned = badges.earned.filter((badge) => badge.group === group);
                if (!earned.length) {
                    return null;
                }
                return (
                    <Section
                        key={group}
                        title={
                            <span className={styles.groupTitle}>
                                <Icon name={GROUP_ICONS[group]} size={18} />
                                {t(`badges.group.${group}`)}
                            </span>
                        }
                    >
                        <div className={styles.grid}>
                            {earned.map((badge) => (
                                <BadgeTile key={badge.id} badge={badge} />
                            ))}
                        </div>
                    </Section>
                );
            })}
        </div>
    );
};

// "Alex earned Giant slayer": a small card under the top bar after a result is saved
// (the API client dispatches `scoreboard:badges` with the save's newBadges).
export const BadgeCelebration = () => {
    const { t } = useI18n();
    const [earned, setEarned] = useState(null);

    useEffect(() => {
        const show = (event) => setEarned({ list: event.detail, key: Date.now() });
        window.addEventListener('scoreboard:badges', show);
        return () => window.removeEventListener('scoreboard:badges', show);
    }, []);

    useEffect(() => {
        if (!earned) {
            return undefined;
        }
        const timer = setTimeout(() => setEarned(null), CELEBRATION_MS);
        return () => clearTimeout(timer);
    }, [earned]);

    if (!earned) {
        return null;
    }

    const lines = earned.list.flatMap((entry) => entry.badges.map((badge) => ({ entry, badge })));

    return (
        <div key={earned.key} className={styles.celebration} role="status">
            <span className={styles.celebrationIcon} aria-hidden="true">
                <Icon name="award" size={22} />
            </span>
            <div className={styles.celebrationBody}>
                <strong>{t('badges.newTitle', { n: lines.length })}</strong>
                <ul className={styles.celebrationList}>
                    {lines.slice(0, 4).map(({ entry, badge }) => (
                        <li key={`${entry.playerId}-${badge.id}-${badge.tier}`}>
                            <Link
                                to={`/players/${entry.player?.username}?tab=badges`}
                                onClick={() => setEarned(null)}
                                data-tier={badge.tier || 'plain'}
                            >
                                <Icon name={badge.icon} size={16} />
                                <span>
                                    {t('badges.earnedBy', {
                                        name: firstNameOf(entry.player),
                                        badge: t(`badges.${badge.id}.name`),
                                    })}
                                    {badge.tier && ` · ${t(`badges.tier.${badge.tier}`)}`}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
                {lines.length > 4 && (
                    <span className="small muted">
                        {t('badges.andMore', { n: lines.length - 4 })}
                    </span>
                )}
            </div>
            <button
                type="button"
                className={styles.celebrationClose}
                onClick={() => setEarned(null)}
                aria-label={t('common.close')}
            >
                <Icon name="x" size={18} />
            </button>
        </div>
    );
};

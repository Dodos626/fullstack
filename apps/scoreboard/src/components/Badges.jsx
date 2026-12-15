import styles from './Badges.module.css';
import { Icon } from './Icon';
import { Empty, Section } from './ui';
import { useI18n } from '../i18n/I18nContext';

const GROUP_ICONS = { general: 'award', mtg: 'cards', fab: 'swords', boardgame: 'meeple' };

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

export const Badges = ({ badges }) => {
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

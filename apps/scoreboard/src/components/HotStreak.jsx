import styles from './HotStreak.module.css';
import { useI18n } from '../i18n/I18nContext';

// Players on more than this many wins in a row on a leaderboard get a flame.
export const HOT_STREAK = 3;

export const isHot = (streak) => streak?.type === 'W' && streak.count > HOT_STREAK;

// A small animated flame with the number of wins in a row.
export const HotStreak = ({ streak }) => {
    const { t } = useI18n();

    if (!isHot(streak)) {
        return null;
    }

    const text = t('leaderboard.hotStreak', { n: streak.count });

    return (
        <span className={styles.streak} title={text} aria-label={text} role="img">
            <svg viewBox="0 0 24 24" className={styles.flame} aria-hidden="true">
                <path
                    className={styles.outer}
                    d="M12 2c.6 3.2 2.6 5 4.4 6.9C18.2 10.8 19 12.6 19 15a7 7 0 1 1-14 0c0-2 .8-3.6 2-4.9.2 1.6 1 2.8 2.3 3.4C8.9 9.6 10.2 5.6 12 2Z"
                />
                <path
                    className={styles.inner}
                    d="M12 11c.4 1.7 1.5 2.6 2.3 3.6.6.7.9 1.5.9 2.4a3.2 3.2 0 0 1-6.4 0c0-1.1.5-2 1.2-2.7.2.7.6 1.2 1.2 1.4-.2-1.8.2-3.3.8-4.7Z"
                />
            </svg>
            <span className={styles.count}>{streak.count}</span>
        </span>
    );
};

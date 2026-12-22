import styles from './LifeCounter.module.css';
import { Icon } from '../components/Icon';
import { useI18n } from '../i18n/I18nContext';
import { alive } from './session';

// A minimised life counter game: one tap goes back to it.
export const ResumePill = ({ session, onResume }) => {
    const { t } = useI18n();
    return (
        <button type="button" className={styles.resume} onClick={onResume}>
            <Icon name="heart" size={18} />
            <span className="ellipsis">
                <strong>{t('life.resume')}</strong>
                <span className={styles.resumeDetail}>
                    {session.tournament
                        ? `${t('game.table')} ${session.game?.tableNumber ?? ''}`
                        : session.leaderboard.name}{' '}
                    · {t('life.leftCount', { n: alive(session).length })}
                </span>
            </span>
        </button>
    );
};

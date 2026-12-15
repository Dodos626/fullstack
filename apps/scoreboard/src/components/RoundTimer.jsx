import styles from '../pages/pages.module.css';
import { useCountdown } from '../hooks/useCountdown';
import { useI18n } from '../i18n/I18nContext';

export const RoundTimer = ({ tournament, serverTime }) => {
    const { t } = useI18n();
    const countdown = useCountdown(tournament.roundEndsAt, serverTime);

    if (!countdown) {
        return null;
    }

    return (
        <div className={`${styles.timer} ${countdown.expired ? styles.timerUp : ''}`} role="timer">
            <span className="small">
                {t('tournament.round', { n: tournament.currentRound })} ·{' '}
                {countdown.expired ? t('tournament.timeUp') : t('tournament.timeLeft')}
            </span>
            <span className={styles.timerValue}>{countdown.text}</span>
        </div>
    );
};

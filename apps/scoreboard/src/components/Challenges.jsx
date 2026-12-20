import { Link } from 'react-router-dom';
import styles from './Challenges.module.css';
import { Icon } from './Icon';
import { Avatar } from './ui';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { firstNameOf } from '../games/players';

const DAY = 24 * 3600 * 1000;

// "12 days left", "Last day", "Starts in 3 days" or "Ended".
export const useChallengeTiming = () => {
    const { t } = useI18n();
    return (challenge) => {
        const now = Date.now();
        if (challenge.status === 'upcoming') {
            return t('challenges.startsIn', {
                n: Math.max(1, Math.ceil((new Date(challenge.startsAt) - now) / DAY)),
            });
        }
        if (challenge.status === 'ended') {
            return t('challenges.ended');
        }
        const days = Math.ceil((new Date(challenge.endsAt) - now) / DAY);
        return days <= 1 ? t('challenges.lastDay') : t('challenges.daysLeft', { n: days });
    };
};

// What counts, e.g. "Commander · MTG Commander" or "Any game".
export const useChallengeScope = () => {
    const { t, label } = useI18n();
    const { getGame } = useGames();
    return (challenge) =>
        challenge.leaderboard?.name ||
        (challenge.gameType
            ? label(getGame(challenge.gameType)?.name) || challenge.gameType
            : t('challenges.anyGame'));
};

export const ProgressBar = ({ value, target, label, mine }) => {
    const percent = Math.min(100, Math.round((value / target) * 100));
    return (
        <span
            className={styles.track}
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={target}
            aria-valuenow={Math.min(value, target)}
            data-done={value >= target || undefined}
            data-mine={mine || undefined}
        >
            <span className={styles.fill} style={{ width: `${percent}%` }} />
        </span>
    );
};

const ProgressLine = ({ row, target, you }) => {
    const { t } = useI18n();
    const name = you ? t('challenges.you') : firstNameOf(row.player);
    return (
        <span className={styles.line}>
            <span className={styles.lineName}>
                {row.completed && <Icon name="check" size={14} />}
                {name}
            </span>
            <ProgressBar value={row.value} target={target} label={name} mine={you} />
            <span className={`small tabular ${styles.lineValue}`}>
                {t('badges.progress', { value: row.value, target })}
            </span>
        </span>
    );
};

// Compact card for the home page: title, time left, the leader and the viewer's progress.
export const ChallengeCard = ({ challenge }) => {
    const { t } = useI18n();
    const timing = useChallengeTiming();
    const scope = useChallengeScope();
    const leader = challenge.top[0];
    const mine = challenge.mine;
    const showMine = mine && leader?.playerId !== mine.playerId;

    return (
        <Link to={`/challenges/${challenge.id}`} className={styles.card}>
            <span className={styles.head}>
                <span className={styles.icon} aria-hidden="true">
                    <Icon name="target" size={20} />
                </span>
                <span className="grow" style={{ minWidth: 0 }}>
                    <strong className="ellipsis" style={{ display: 'block' }}>
                        {challenge.title}
                    </strong>
                    <span className="small muted">
                        {t(`challenges.metric.${challenge.metric}.goal`, { n: challenge.target })}
                        {' · '}
                        {scope(challenge)}
                    </span>
                </span>
                <span className={styles.timing} data-status={challenge.status}>
                    {timing(challenge)}
                </span>
            </span>
            {leader ? (
                <span className={styles.lines}>
                    <ProgressLine
                        row={leader}
                        target={challenge.target}
                        you={mine?.playerId === leader.playerId}
                    />
                    {showMine && <ProgressLine row={mine} target={challenge.target} you />}
                </span>
            ) : (
                <span className="small muted">{t('challenges.noProgress')}</span>
            )}
        </Link>
    );
};

// Everyone's progress, best first, for the challenge page.
export const ChallengeProgress = ({ challenge, myPlayerId }) => {
    const { t, formatDate } = useI18n();
    return (
        <ol className={styles.board}>
            {challenge.progress.map((row, index) => {
                const you = row.playerId === myPlayerId;
                return (
                    <li key={row.playerId} className={styles.boardRow} data-mine={you || undefined}>
                        <span className={`tabular ${styles.rank}`}>{index + 1}</span>
                        <Avatar player={row.player} />
                        <span className={styles.boardBody}>
                            <span className="spread">
                                <Link
                                    to={`/players/${row.player?.username}`}
                                    className={styles.name}
                                >
                                    {row.player?.displayName}
                                    {you && (
                                        <span className="small muted">
                                            {' '}
                                            · {t('challenges.you')}
                                        </span>
                                    )}
                                </Link>
                                <span className="small tabular">
                                    {t('badges.progress', {
                                        value: row.value,
                                        target: challenge.target,
                                    })}
                                </span>
                            </span>
                            <ProgressBar
                                value={row.value}
                                target={challenge.target}
                                label={row.player?.displayName}
                                mine={you}
                            />
                            {row.completed && (
                                <span className={styles.done}>
                                    <Icon name="check" size={14} />
                                    {t('challenges.completedOn', {
                                        date: formatDate(row.completedAt),
                                    })}
                                </span>
                            )}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
};

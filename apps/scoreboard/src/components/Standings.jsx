import { Link } from 'react-router-dom';
import styles from './domain.module.css';
import { Avatar, Empty, Form } from './ui';
import { useI18n } from '../i18n/I18nContext';
import { Medal } from './Icon';

const record = (row) => `${row.wins}-${row.losses}-${row.draws}`;

export const Podium = ({ rows }) => {
    const { t } = useI18n();
    const top = rows.slice(0, 3);

    if (top.length < 3 || top[0].games === 0) {
        return null;
    }

    const order = [top[1], top[0], top[2]];

    return (
        <div className={styles.podium}>
            {order.map((row) => (
                <Link
                    key={row.playerId}
                    to={`/players/${row.player?.username}`}
                    className={styles.podiumSpot}
                >
                    <span className={styles.podiumAvatar}>
                        <Avatar player={row.player} size={row.rank === 1 ? 'large' : undefined} />
                        <span className={styles.podiumMedal}>
                            <Medal rank={row.rank} size={24} />
                        </span>
                    </span>
                    <span className={styles.podiumName}>{row.player?.firstName}</span>
                    <span className={styles.podiumPts}>
                        {row.points} <span className="small muted">{t('leaderboard.points')}</span>
                    </span>
                </Link>
            ))}
        </div>
    );
};

export const Standings = ({ rows, empty }) => {
    const { t } = useI18n();

    if (!rows?.length) {
        return <Empty>{empty || t('leaderboard.noGames')}</Empty>;
    }

    return (
        <div className={styles.standings} role="list">
            {rows.map((row) => (
                <Link
                    key={row.playerId}
                    role="listitem"
                    to={`/players/${row.player?.username}`}
                    className={`${styles.standingRow} ${row.dropped ? styles.dropped : ''}`}
                >
                    <span className={styles.rank}>
                        {row.rank && row.rank <= 3 ? (
                            <Medal rank={row.rank} size={28} />
                        ) : (
                            (row.rank ?? '–')
                        )}
                    </span>
                    <span className={styles.who}>
                        <Avatar player={row.player} />
                        <span className={styles.whoText}>
                            <span className={styles.whoName}>
                                {row.player?.displayName || '?'}
                                {row.dropped && (
                                    <span className="small muted">
                                        {' '}
                                        · {t('tournament.dropped')}
                                    </span>
                                )}
                            </span>
                            <span className={styles.whoSub}>
                                <span title={t('leaderboard.record')}>{record(row)}</span>
                                <span>{row.winRate}%</span>
                                {row.form?.length > 0 && <Form results={row.form} />}
                            </span>
                        </span>
                    </span>
                    <span className={styles.points}>
                        <span className={styles.pointsValue}>{row.points}</span>
                        <span className={styles.pointsLabel}>{t('leaderboard.points')}</span>
                    </span>
                </Link>
            ))}
        </div>
    );
};

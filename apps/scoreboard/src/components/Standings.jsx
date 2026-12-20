import { Link } from 'react-router-dom';
import styles from './domain.module.css';
import { Avatar, Empty, Form } from './ui';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { Icon, Medal } from './Icon';
import { HotStreak } from './HotStreak';

const record = (row) => `${row.wins}-${row.losses}-${row.draws}`;

export const Podium = ({ rows, minGames = 0, casual = false }) => {
    const { t } = useI18n();
    const top = rankRows(rows, { minGames }).ranked.slice(0, 3);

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
                    <span className={styles.podiumName}>
                        {row.player?.firstName}
                        <HotStreak streak={row.streak} />
                    </span>
                    <span className={styles.podiumPts}>
                        {row.points}{' '}
                        <span className="small muted">
                            {t(casual ? 'quick.wins' : 'leaderboard.points')}
                        </span>
                    </span>
                </Link>
            ))}
        </div>
    );
};

// Players need this many games before they get a rank on a leaderboard.
export const MIN_RANKED_GAMES = 3;

const Movement = ({ row }) => {
    const { t } = useI18n();
    if (!row.previousRank || !row.rank || row.previousRank === row.rank) {
        return null;
    }
    const up = row.previousRank > row.rank;
    return (
        <span
            className={`${styles.move} ${up ? styles.moveUp : styles.moveDown}`}
            title={t(up ? 'quick.movedUp' : 'quick.movedDown', {
                n: Math.abs(row.previousRank - row.rank),
            })}
        >
            <Icon name={up ? 'up' : 'down'} size={12} strokeWidth={3} />
            {Math.abs(row.previousRank - row.rank)}
        </span>
    );
};

// Splits standings into ranked rows and newcomers with too few games, and marks shared ranks.
const rankRows = (rows, { minGames = 0 } = {}) => {
    const ranked = rows.filter((row) => !minGames || (row.games ?? minGames) >= minGames);
    const unranked = rows.filter((row) => minGames && (row.games ?? minGames) < minGames);
    const counts = ranked.reduce(
        (map, row) => map.set(row.rank, (map.get(row.rank) || 0) + 1),
        new Map()
    );
    return {
        ranked: ranked.map((row) => ({ ...row, tied: counts.get(row.rank) > 1 })),
        unranked,
    };
};

// `scoreLabel` (e.g. "VP") adds total and average victory points to each row.
const Row = ({ row, mine, unranked, recordLabel, scoreLabel, casual }) => {
    const { t } = useI18n();
    return (
        <Link
            role="listitem"
            to={`/players/${row.player?.username}`}
            className={`${styles.standingRow} ${row.dropped ? styles.dropped : ''} ${mine ? styles.mine : ''}`}
            aria-current={mine ? 'true' : undefined}
        >
            <span className={styles.rank}>
                {unranked ? (
                    '–'
                ) : row.place && row.place.includes('–') ? (
                    // Elimination placings shared by everyone out in the same round.
                    <span className="small">{row.place}</span>
                ) : row.rank && row.rank <= 3 && !row.tied ? (
                    <Medal rank={row.rank} size={28} />
                ) : (
                    <span>
                        {row.tied ? 'T' : ''}
                        {row.rank ?? '–'}
                    </span>
                )}
                {!casual && <Movement row={row} />}
            </span>
            <span className={styles.who}>
                <Avatar player={row.player} />
                <span className={styles.whoText}>
                    <span className={styles.whoName}>
                        {row.player?.displayName || '?'}
                        {!casual && !unranked && <HotStreak streak={row.streak} />}
                        {mine && <span className={styles.youTag}>{t('quick.you')}</span>}
                        {row.dropped && (
                            <span className="small muted"> · {t('tournament.dropped')}</span>
                        )}
                    </span>
                    <span className={styles.whoSub}>
                        {unranked ? (
                            <span>
                                {t('quick.unrankedProgress', {
                                    n: row.games,
                                    min: MIN_RANKED_GAMES,
                                })}
                            </span>
                        ) : (
                            <>
                                <span title={t('leaderboard.record')}>
                                    {casual
                                        ? t('breakdown.gamesN', { n: row.games })
                                        : recordLabel
                                          ? recordLabel(row)
                                          : record(row)}
                                </span>
                                <span>{row.winRate}%</span>
                                {scoreLabel && row.scoredGames > 0 && (
                                    <span
                                        title={t('leaderboard.scoreTotals', {
                                            label: scoreLabel,
                                            total: row.totalScore,
                                            average: row.averageScore,
                                        })}
                                    >
                                        ⌀ {row.averageScore} {scoreLabel}
                                    </span>
                                )}
                                {!casual && row.form?.length > 0 && <Form results={row.form} />}
                            </>
                        )}
                    </span>
                </span>
            </span>
            <span className={styles.points}>
                <span className={styles.pointsValue}>{row.points}</span>
                <span className={styles.pointsLabel}>
                    {t(casual ? 'quick.wins' : 'leaderboard.points')}
                </span>
            </span>
        </Link>
    );
};

// `minGames` hides players with fewer games under an "Unranked" heading (leaderboards only;
// tournaments rank everyone). The logged-in player's row is highlighted.
export const Standings = ({
    rows,
    empty,
    minGames = 0,
    recordLabel,
    scoreLabel,
    casual = false,
}) => {
    const { t } = useI18n();
    const { me } = useAuth();
    const myId = me?.player?.id;

    if (!rows?.length) {
        return <Empty icon="trophy">{empty || t('leaderboard.noGames')}</Empty>;
    }

    const { ranked, unranked } = rankRows(rows, { minGames });
    const mineIndex = ranked.findIndex((row) => row.playerId === myId);
    const mine = ranked[mineIndex];
    const usesPlaces = ranked.some((row) => row.place);
    const ahead =
        mineIndex > 0
            ? ranked
                  .slice(0, mineIndex)
                  .reverse()
                  .find((row) => (usesPlaces ? row.rank < mine.rank : row.points > mine.points))
            : null;

    return (
        <div className="stack">
            {mine && mine.rank > 0 && (
                <div className={styles.youBar}>
                    <span>
                        <strong>
                            {t('quick.youRank', { rank: `${mine.tied ? 'T' : ''}${mine.rank}` })}
                        </strong>
                        {' · '}
                        {ahead
                            ? usesPlaces
                                ? t('quick.behindPlace', {
                                      n: mine.rank - ahead.rank,
                                      rank: mine.rank - ahead.rank,
                                      name: ahead.player?.firstName || ahead.player?.displayName,
                                  })
                                : t(casual ? 'leaderboard.behindWins' : 'quick.behind', {
                                      n: ahead.points - mine.points,
                                      name: ahead.player?.firstName || ahead.player?.displayName,
                                  })
                            : (!usesPlaces && mineIndex === 0) || (usesPlaces && mine.rank === 1)
                              ? t('quick.leading')
                              : null}
                    </span>
                </div>
            )}
            {ranked.length > 0 && (
                <div className={styles.standings} role="list">
                    {ranked.map((row) => (
                        <Row
                            key={row.playerId}
                            row={row}
                            mine={row.playerId === myId}
                            recordLabel={recordLabel}
                            scoreLabel={scoreLabel}
                            casual={casual}
                        />
                    ))}
                </div>
            )}
            {unranked.length > 0 && (
                <>
                    <span className="small muted">
                        {t('quick.unrankedHint', { min: MIN_RANKED_GAMES })}
                    </span>
                    <div className={styles.standings} role="list">
                        {unranked.map((row) => (
                            <Row
                                key={row.playerId}
                                row={row}
                                mine={row.playerId === myId}
                                unranked
                            />
                        ))}
                    </div>
                </>
            )}
        </div>
    );
};

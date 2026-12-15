import styles from './domain.module.css';
import { Badge, Card, Mana } from './ui';
import { metaSummary } from './MetaValue';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { getPresentation } from '../games/presentation';
import { Icon } from './Icon';

const groupByTeam = (participants) => {
    const teams = new Map();
    for (const participant of participants) {
        const list = teams.get(participant.team) || [];
        list.push(participant);
        teams.set(participant.team, list);
    }
    return [...teams.entries()].sort(
        ([, a], [, b]) => (a[0].placement ?? 99) - (b[0].placement ?? 99)
    );
};

const Versus = ({ game, participantFields }) => {
    const { label } = useI18n();
    const [a, b] = game.participants;
    const hasScore = a.score !== null && a.score !== undefined;
    const side = (entry) => (
        <span className={styles.versusSide}>
            <span className={`ellipsis ${entry.result === 'win' ? styles.winner : ''}`}>
                <strong>{entry.player?.displayName}</strong>
            </span>
            <span className={styles.lineupMeta}>
                {metaSummary(participantFields, entry.meta, label)}
                {entry.meta?.colors && <Mana colors={entry.meta.colors} />}
            </span>
        </span>
    );

    return (
        <div className={styles.versus}>
            {side(a)}
            <span className={styles.versusScore}>
                {game.status !== 'completed'
                    ? 'vs'
                    : hasScore
                      ? `${a.score}–${b.score}`
                      : a.result === 'draw'
                        ? '½–½'
                        : a.result === 'win'
                          ? '1–0'
                          : '0–1'}
            </span>
            {side(b)}
        </div>
    );
};

const Lineup = ({ game, participantFields }) => {
    const { t, label } = useI18n();
    const ordered =
        game.shape === 'teams'
            ? groupByTeam(game.participants).flatMap(([, members]) => members)
            : game.participants;

    return (
        <div className={styles.lineup}>
            {ordered.map((entry) => (
                <div
                    key={entry.playerId}
                    className={`${styles.lineupRow} ${entry.result === 'win' ? styles.lineupWinner : ''}`}
                >
                    <span className={styles.lineupPlace}>
                        {game.shape === 'coop'
                            ? ''
                            : game.shape === 'teams'
                              ? `T${entry.team}`
                              : (entry.placement ?? '·')}
                    </span>
                    <span className="grow">
                        <span className="ellipsis" style={{ display: 'block' }}>
                            {entry.player?.displayName}
                        </span>
                        <span className={styles.lineupMeta}>
                            {metaSummary(participantFields, entry.meta, label)}
                        </span>
                    </span>
                    <span className="small muted tabular row" style={{ gap: 6 }}>
                        {entry.meta?.colors && <Mana colors={entry.meta.colors} />}
                        {entry.score !== null && entry.score !== undefined && (
                            <strong style={{ color: 'var(--text)' }}>{entry.score}</strong>
                        )}
                        {entry.points ? t('game.points', { n: entry.points }) : ''}
                    </span>
                </div>
            ))}
        </div>
    );
};

export const GameCard = ({ game, showLeaderboard, to }) => {
    const { t, label, relative } = useI18n();
    const { participantFields, gameFields } = useGames();
    const leaderboard = game.leaderboard;
    const lookup = leaderboard || {};
    const pFields = participantFields(lookup);
    const gFields = gameFields(lookup);
    const presentation = getPresentation(leaderboard?.gameType);
    const coopResult = game.shape === 'coop' && game.participants[0]?.result;
    const title = metaSummary(gFields, game.meta, label);

    return (
        <Card to={to ?? `/games/${game.id}`} className={styles.gameCard}>
            <div className={styles.gameHead}>
                <span className="row ellipsis">
                    {showLeaderboard && leaderboard && (
                        <Icon
                            name={presentation.icon}
                            size={16}
                            style={{ color: presentation.accent }}
                        />
                    )}
                    <span className={`ellipsis ${styles.gameTitle}`}>
                        {title || (showLeaderboard ? leaderboard?.name : t(`shape.${game.shape}`))}
                    </span>
                </span>
                <span className="row">
                    {game.status !== 'completed' && <Badge>{t('game.pending')}</Badge>}
                    {game.tableNumber && (
                        <span>
                            {t('game.table')} {game.tableNumber}
                        </span>
                    )}
                    <span>{relative(game.playedAt)}</span>
                </span>
            </div>
            {showLeaderboard && title && leaderboard && (
                <span className="small muted">{leaderboard.name}</span>
            )}
            {coopResult && (
                <strong className={coopResult === 'win' ? styles.winner : ''}>
                    {coopResult === 'win' ? t('game.groupWon') : t('game.groupLost')}
                </strong>
            )}
            {game.shape === '1v1' && game.participants.length === 2 ? (
                <Versus game={game} participantFields={pFields} />
            ) : (
                <Lineup game={game} participantFields={pFields} />
            )}
        </Card>
    );
};

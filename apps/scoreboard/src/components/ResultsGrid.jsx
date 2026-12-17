import { Link } from 'react-router-dom';
import styles from './ResultsGrid.module.css';
import { useI18n } from '../i18n/I18nContext';

const initials = (player) => {
    const words = (player?.displayName || '?').split(/\s+/).filter(Boolean);
    return words.length > 1 ? `${words[0][0]}${words.at(-1)[0]}` : words[0].slice(0, 2);
};

// Round robin results: every player against every other, read across a row. Cells show
// W/L/D with the game score (2-1) and link to the match; scheduled matches show their round.
// Rows follow the standings; the first column stays put while the grid scrolls sideways.
export const ResultsGrid = ({ data }) => {
    const { t } = useI18n();
    const players = data.standings
        .map((row) => ({ ...row.player, id: row.playerId, rank: row.rank, dropped: row.dropped }))
        .filter((player) => player.id);
    const cells = new Map();
    for (const round of data.rounds.filter((entry) => entry.phase !== 'cut')) {
        for (const game of round.games) {
            const [a, b] = game.participants;
            if (!a || !b) continue;
            for (const [self, other] of [
                [a, b],
                [b, a],
            ]) {
                cells.set(`${self.playerId}:${other.playerId}`, {
                    game,
                    round: round.round,
                    result: game.status === 'completed' ? self.result : null,
                    score:
                        game.status === 'completed' &&
                        Number.isFinite(self.score) &&
                        Number.isFinite(other.score)
                            ? `${self.score}-${other.score}`
                            : null,
                });
            }
        }
    }
    // Matches still to come, from the stored schedule.
    (data.structure.schedule || []).forEach((round, index) => {
        for (const [a, b] of round.tables) {
            for (const key of [`${a}:${b}`, `${b}:${a}`]) {
                if (!cells.has(key)) {
                    // Played as a bye once either player dropped.
                    const cancelled = players.some((p) => (p.id === a || p.id === b) && p.dropped);
                    cells.set(key, { round: index + 1, planned: true, void: cancelled });
                }
            }
        }
    });
    if (!players.length) return null;
    const letter = { win: 'W', loss: 'L', draw: 'D' };

    return (
        <div className="stack">
            <div className={styles.scroller} tabIndex={0} role="region" aria-label={t('elim.grid')}>
                <table className={styles.grid}>
                    <thead>
                        <tr>
                            <th scope="col" className={styles.corner}>
                                {t('elim.player')}
                            </th>
                            {players.map((player) => (
                                <th
                                    key={player.id}
                                    scope="col"
                                    className={styles.colHead}
                                    title={player.displayName}
                                >
                                    {player.rank}
                                </th>
                            ))}
                            <th scope="col" className={styles.colHead}>
                                {t('leaderboard.points')}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {players.map((player) => {
                            const row = data.standings.find(
                                (entry) => entry.playerId === player.id
                            );
                            return (
                                <tr
                                    key={player.id}
                                    className={player.dropped ? styles.dropped : ''}
                                >
                                    <th scope="row" className={styles.rowHead}>
                                        <span className={styles.rank}>{player.rank}</span>
                                        <span className={styles.rowName}>
                                            {player.displayName}
                                            <span className={styles.rowInitials}>
                                                {initials(player)}
                                            </span>
                                        </span>
                                    </th>
                                    {players.map((other) => {
                                        if (other.id === player.id) {
                                            return (
                                                <td
                                                    key={other.id}
                                                    className={styles.self}
                                                    aria-hidden="true"
                                                />
                                            );
                                        }
                                        const cell = cells.get(`${player.id}:${other.id}`);
                                        const label = `${player.displayName} – ${other.displayName}`;
                                        if (!cell) {
                                            return (
                                                <td key={other.id} aria-label={label}>
                                                    <span className={styles.none}>·</span>
                                                </td>
                                            );
                                        }
                                        const content = cell.void ? (
                                            <span className={styles.none}>–</span>
                                        ) : cell.result ? (
                                            <>
                                                <strong>{letter[cell.result]}</strong>
                                                {cell.score && (
                                                    <span className={styles.score}>
                                                        {cell.score}
                                                    </span>
                                                )}
                                            </>
                                        ) : (
                                            <span className={styles.round}>
                                                {t('elim.roundShort', { n: cell.round })}
                                            </span>
                                        );
                                        return (
                                            <td
                                                key={other.id}
                                                className={cell.result ? styles[cell.result] : ''}
                                                title={`${label} · ${t('tournament.round', { n: cell.round })}`}
                                            >
                                                {cell.game ? (
                                                    <Link
                                                        to={`/games/${cell.game.id}`}
                                                        className={styles.cell}
                                                        aria-label={`${label}: ${cell.result ? t(`result.${cell.result}`) : t('tournament.round', { n: cell.round })}`}
                                                    >
                                                        {content}
                                                    </Link>
                                                ) : (
                                                    <span className={styles.cell}>{content}</span>
                                                )}
                                            </td>
                                        );
                                    })}
                                    <td className={styles.points}>{row?.points ?? 0}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            <p className="small muted">{t('elim.gridHint')}</p>
        </div>
    );
};

// Player-reported results of tournament tables (see the backend's scoreboard.report.js).
// A report waits in `game.meta.report` until another player at the table confirms it.

export const reportOf = (game) =>
    game?.status !== 'completed' && game?.meta?.report ? game.meta.report : null;

export const seatOf = (game, playerId) =>
    playerId ? game.participants.find((entry) => entry.playerId === playerId) : null;

const firstName = (entry) => entry?.player?.firstName || entry?.player?.displayName || '?';

export const reporterName = (game, report) =>
    firstName(game.participants.find((entry) => entry.playerId === report.reportedBy));

// The viewer's pending table in the current round, if they are playing.
export const myTableIn = (data, playerId) => {
    if (!playerId || data.tournament.status !== 'live') {
        return null;
    }
    const round = data.rounds.find((entry) => entry.round === data.tournament.currentRound);
    return (
        round?.games.find(
            (game) => game.status !== 'completed' && Boolean(seatOf(game, playerId))
        ) || null
    );
};

// What a player can do with their table: report it, wait for the opponent, or answer
// the opponent's report.
export const reportStateFor = (game, playerId) => {
    const report = reportOf(game);
    if (!report) return 'open';
    if (report.disputed) return 'disputed';
    return report.reportedBy === playerId ? 'waiting' : 'confirm';
};

// "Maria wins 2–1", "Draw", "1. Maria · 2. Petros · 3. Nikos" for a reported result.
export const reportSummary = (game, report, t) => {
    const rows = (report.result || []).map((row) => ({
        ...row,
        entry: game.participants.find((entry) => entry.playerId === row.playerId),
    }));
    if (game.shape === '1v1') {
        const winner = rows.find((row) => row.result === 'win');
        const score =
            rows.length === 2 && rows.every((row) => Number.isFinite(row.score))
                ? `${Math.max(rows[0].score, rows[1].score)}–${Math.min(rows[0].score, rows[1].score)}`
                : '';
        if (!winner) {
            return score
                ? t('match.summaryDraw', { a: rows[0].score, b: rows[1].score })
                : t('game.draw');
        }
        return score
            ? t('match.summary', { winner: firstName(winner.entry), score })
            : t('structure.wins', { name: firstName(winner.entry) });
    }
    if (game.shape === 'coop') {
        return t(rows[0]?.result === 'win' ? 'game.groupWon' : 'game.groupLost');
    }
    return rows
        .filter((row) => row.placement)
        .sort((a, b) => a.placement - b.placement)
        .map(
            (row) =>
                `${row.placement}. ${firstName(row.entry)}${Number.isFinite(row.score) ? ` (${row.score})` : ''}`
        )
        .join(' · ');
};

// Tables of the current round still waiting for a result, for the organiser's summary.
export const openTables = (round) => {
    const open = (round?.games || []).filter((game) => game.status !== 'completed');
    return {
        open,
        unreported: open.filter((game) => !reportOf(game)).length,
        waiting: open.filter((game) => reportOf(game) && !reportOf(game).disputed).length,
        disputed: open.filter((game) => reportOf(game)?.disputed).length,
    };
};

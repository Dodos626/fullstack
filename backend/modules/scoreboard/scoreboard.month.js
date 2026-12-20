const { monthOf, nightOf } = require('./scoreboard.time');

const MIN_EVENTS = 2;

// Player of the month from that month's completed games: 1 point per event (a game night
// in club time) plus 1 per match win. Ties go to win rate, then matches played. Players need
// at least two events. Returns every eligible player, best first, with `rank`.
const playerOfMonth = (games, month) => {
    const players = new Map();
    for (const game of games) {
        if (monthOf(game.playedAt) !== month) continue;
        const night = nightOf(game.playedAt);
        for (const entry of game.participants) {
            if (!entry.result) continue;
            const row = players.get(entry.playerId) || {
                playerId: entry.playerId,
                nights: new Set(),
                wins: 0,
                matches: 0,
            };
            row.nights.add(night);
            row.matches += 1;
            row.wins += entry.result === 'win' ? 1 : 0;
            players.set(entry.playerId, row);
        }
    }
    const rows = [...players.values()]
        .map(({ nights, ...row }) => ({
            ...row,
            events: nights.size,
            points: nights.size + row.wins,
            winRate: row.matches ? Math.round((row.wins / row.matches) * 1000) / 10 : 0,
        }))
        .filter((row) => row.events >= MIN_EVENTS)
        .sort(
            (a, b) =>
                b.points - a.points ||
                b.winRate - a.winRate ||
                b.matches - a.matches ||
                a.playerId - b.playerId
        );
    // Fully tied players share a rank.
    rows.forEach((row, index) => {
        const previous = rows[index - 1];
        row.rank =
            previous &&
            previous.points === row.points &&
            previous.winRate === row.winRate &&
            previous.matches === row.matches
                ? previous.rank
                : index + 1;
    });
    return rows;
};

module.exports = { playerOfMonth, MIN_EVENTS };

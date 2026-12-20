// Small helpers shared by the stats, badges, summary and challenge calculations.

const RESULT_CODE = { win: 'W', draw: 'D', loss: 'L' };
const RESULT_KEY = { win: 'wins', draw: 'draws', loss: 'losses' };

// Win rate as a percentage with one decimal.
const rate = (wins, games) => (games ? Math.round((wins / games) * 1000) / 10 : 0);

const byPlayedAt = (a, b) => new Date(a.playedAt) - new Date(b.playedAt) || a.id - b.id;

// Case- and space-insensitive identity of a text value ('' for anything else).
const key = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');

// The players a participant played against: everyone else with a result, except teammates
// (co-op games have no opponents).
const opponentsOf = (game, self) =>
    game.participants.filter(
        (other) =>
            other.playerId !== self.playerId &&
            other.result &&
            game.shape !== 'coop' &&
            (game.shape !== 'teams' || other.team !== self.team)
    );

// Counts one result into a { games, wins, draws, losses } row.
const tally = (row, result) => {
    row.games += 1;
    if (RESULT_KEY[result]) {
        row[RESULT_KEY[result]] += 1;
    }
    return row;
};

// Longest run of `type` in a list of results.
const longestRun = (results, type) => {
    let best = 0;
    let run = 0;
    for (const result of results) {
        run = result === type ? run + 1 : 0;
        best = Math.max(best, run);
    }
    return best;
};

// The value the list ends on and how many times in a row: { value, count }, or null.
const trailingRun = (results) => {
    if (!results.length) {
        return null;
    }
    const value = results.at(-1);
    let count = 0;
    for (let index = results.length - 1; index >= 0 && results[index] === value; index -= 1) {
        count += 1;
    }
    return { value, count };
};

// Every round of a tournament bracket: elimination brackets keep their rounds per section
// (winners, losers, finals), Swiss-cut brackets in one list.
const bracketRounds = (bracket) =>
    bracket?.sections
        ? bracket.sections.flatMap((section) => section.rounds || [])
        : Array.isArray(bracket?.rounds)
          ? bracket.rounds
          : [];

// Player ids seated in a bracket round, including players waiting for the next round.
const roundPlayerIds = (round) =>
    [...(round.tables || []).flatMap((table) => table.slots || []), ...(round.waiting || [])].map(
        (slot) => slot.playerId
    );

module.exports = {
    RESULT_CODE,
    rate,
    byPlayedAt,
    key,
    opponentsOf,
    tally,
    longestRun,
    trailingRun,
    bracketRounds,
    roundPlayerIds,
};

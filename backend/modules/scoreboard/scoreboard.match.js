const { HttpError } = require('./scoreboard.errors');

// Best-of matches for 1v1 card games. A match is stored on the game as
// `meta.games: ['a' | 'b' | 'draw', …]` (the winner of each game in order) with
// `meta.sides: [playerIdA, playerIdB]` and `meta.bestOf`. Both players keep the same deck for the whole match, so decks stay
// on the participants. Each player's `score` becomes their games won.

const BEST_OF = [1, 3, 5];

// The best-of a game is played as: the tournament's, else the leaderboard's.
// Only 1v1 games with a best-of format setting use it (Magic); others are a single game.
const bestOfFor = ({ format, leaderboard, tournament, shape }) => {
    if (shape !== '1v1' || !format?.bestOf) {
        return 1;
    }
    const value = Number(tournament?.meta?.bestOf ?? leaderboard?.pointsConfig?.bestOf);
    return BEST_OF.includes(value) ? value : format.bestOf;
};

// Validates the list of game winners and returns the match result, or throws.
// A match ends as soon as someone reaches the wins needed; drawn games do not count
// towards that, so a match can run past `bestOf` games only by draws (MTR allows it).
// `ended`: the match stopped before anyone won it (round time ran out, or conceded draw).
const resolveMatch = (games, bestOf, { ended = false } = {}) => {
    if (!Array.isArray(games) || !games.length) {
        throw new HttpError(400, 'Enter the winner of each game');
    }
    if (games.some((game) => !['a', 'b', 'draw'].includes(game))) {
        throw new HttpError(400, 'Each game is won by one of the players or drawn');
    }
    const needed = Math.ceil(bestOf / 2);
    const wins = { a: 0, b: 0 };
    games.forEach((game, index) => {
        if (wins.a >= needed || wins.b >= needed) {
            throw new HttpError(400, `The match was already won before game ${index + 1}`);
        }
        if (game !== 'draw') {
            wins[game] += 1;
        }
    });
    if (games.length > bestOf + 2) {
        throw new HttpError(400, 'Too many games for this match');
    }
    const finished = wins.a >= needed || wins.b >= needed;
    if (!finished && !ended) {
        throw new HttpError(
            400,
            `Nobody has won ${needed} games yet: add the next game or end the match`
        );
    }
    const result =
        wins.a > wins.b ? ['win', 'loss'] : wins.a < wins.b ? ['loss', 'win'] : ['draw', 'draw'];
    return {
        scores: [wins.a, wins.b],
        results: result,
        finished,
    };
};

module.exports = { BEST_OF, bestOfFor, resolveMatch };

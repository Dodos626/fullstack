const { boardTitle } = require('./scoreboard.badges');

// Club challenges: progress per player, computed from completed stat games
// ({ id, leaderboardId, tournamentId, playedAt, leaderboard: { gameType }, participants }).

const METRICS = [
    'gamesPlayed',
    'wins',
    'distinctTitles',
    'distinctCommanders',
    'distinctHeroes',
    'tournamentsPlayed',
    'gameDays',
];

// Metrics that only make sense for one game type.
const METRIC_GAME_TYPES = {
    distinctCommanders: 'mtg',
    distinctHeroes: 'fab',
};

const key = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
const dayOf = (date) => new Date(date).toISOString().slice(0, 10);

// What one game adds for a player: a value to count, or a key for a distinct count.
const CONTRIBUTIONS = {
    gamesPlayed: () => ({ count: 1 }),
    wins: (game, self) => ({ count: self.result === 'win' ? 1 : 0 }),
    distinctTitles: (game) => ({ distinct: key(boardTitle(game)) }),
    distinctCommanders: (game, self) => ({
        distinct: game.leaderboard?.gameType === 'mtg' ? key(self.meta?.commander) : '',
    }),
    distinctHeroes: (game, self) => ({
        distinct: game.leaderboard?.gameType === 'fab' ? key(self.meta?.hero) : '',
    }),
    tournamentsPlayed: (game) => ({ distinct: game.tournamentId ? String(game.tournamentId) : '' }),
    gameDays: (game) => ({ distinct: dayOf(game.playedAt) }),
};

const statusOf = (challenge, now = new Date()) =>
    new Date(challenge.startsAt) > now
        ? 'upcoming'
        : new Date(challenge.endsAt) < now
          ? 'ended'
          : 'active';

const inScope = (challenge, game) => {
    const playedAt = new Date(game.playedAt);
    return (
        playedAt >= new Date(challenge.startsAt) &&
        playedAt <= new Date(challenge.endsAt) &&
        (!challenge.leaderboardId || game.leaderboardId === challenge.leaderboardId) &&
        (!challenge.gameType || game.leaderboard?.gameType === challenge.gameType)
    );
};

// Every player who played in scope, best first: { playerId, value, completed, completedAt }.
// completedAt is when the player reached the target.
const computeChallengeProgress = (challenge, games) => {
    const contribute = CONTRIBUTIONS[challenge.metric];
    if (!contribute) {
        return [];
    }
    const rows = new Map();
    const sorted = games
        .filter((game) => inScope(challenge, game))
        .sort((a, b) => new Date(a.playedAt) - new Date(b.playedAt) || a.id - b.id);

    for (const game of sorted) {
        for (const self of game.participants) {
            if (!self.result) {
                continue;
            }
            const row = rows.get(self.playerId) || {
                playerId: self.playerId,
                value: 0,
                seen: new Set(),
                completedAt: null,
            };
            const { count = 0, distinct } = contribute(game, self);
            if (distinct && !row.seen.has(distinct)) {
                row.seen.add(distinct);
                row.value += 1;
            }
            row.value += count;
            if (!row.completedAt && row.value >= challenge.target) {
                row.completedAt = new Date(game.playedAt).toISOString();
            }
            rows.set(self.playerId, row);
        }
    }

    return [...rows.values()]
        .map(({ playerId, value, completedAt }) => ({
            playerId,
            value,
            completed: Boolean(completedAt),
            completedAt,
        }))
        .sort(
            (a, b) =>
                b.value - a.value ||
                (a.completedAt || '~').localeCompare(b.completedAt || '~') ||
                a.playerId - b.playerId
        );
};

module.exports = { METRICS, METRIC_GAME_TYPES, statusOf, computeChallengeProgress };

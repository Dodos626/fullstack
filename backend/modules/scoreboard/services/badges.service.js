const { sequelize } = require('../../../models');
const { computeBadges, tournamentResult } = require('../scoreboard.badges');
const { attachPlayers } = require('./shared');
const { loadTimeline, visibleLeaderboardIds, gamesOf } = require('./timeline.service');

// tournament id → { stamp, result }: getTournament is only called again when the tournament
// or one of its entries changed.
const results = new Map();
// Badges look at the finished event from the club's point of view, never a viewer's.
const SYSTEM_VIEWER = { id: 0, role: 'admin' };

// Every finished tournament reduced to what the badges need, with its leaderboard id.
const loadTournamentResults = async () => {
    // Lazy: tournaments.service requires services that require this one.
    const { getTournament } = require('./tournaments.service');
    const finished = await sequelize.query(
        `SELECT t.id, t."leaderboardId",
                concat(t."updatedAt", '|', t."finishedAt", '|', max(e."updatedAt")) AS stamp
         FROM "ScoreboardTournaments" t
         LEFT JOIN "ScoreboardTournamentPlayers" e ON e."tournamentId" = t.id
         WHERE t.status = 'finished'
         GROUP BY t.id`,
        { type: sequelize.QueryTypes.SELECT }
    );
    const ids = new Set(finished.map((row) => row.id));
    for (const id of results.keys()) {
        if (!ids.has(id)) results.delete(id);
    }
    const loaded = await Promise.all(
        finished.map(async ({ id, leaderboardId, stamp }) => {
            const cached = results.get(id);
            if (cached?.stamp === stamp) {
                return cached.result;
            }
            const detail = await getTournament(id, SYSTEM_VIEWER).catch(() => null);
            const result = detail ? { ...tournamentResult(detail), leaderboardId } : null;
            results.set(id, { stamp, result });
            return result;
        })
    );
    return loaded.filter(Boolean);
};

// Club-wide badge inputs for one viewer: every game and finished tournament (so badges and
// their dates are the same for everyone), plus which badge sources the viewer may see.
const badgeContext = async (viewer) => {
    const [timeline, tournaments] = await Promise.all([loadTimeline(), loadTournamentResults()]);
    const visible = visibleLeaderboardIds(viewer, timeline.leaderboards);
    const gameBoard = new Map(timeline.games.map((game) => [game.id, game.leaderboardId]));
    const tournamentBoard = new Map(tournaments.map((entry) => [entry.id, entry.leaderboardId]));
    return {
        timeline,
        allGames: timeline.games,
        tournaments,
        isVisible: ({ gameId, tournamentId }) =>
            visible.has(gameId ? gameBoard.get(gameId) : tournamentBoard.get(tournamentId)),
    };
};

const tierKey = (badge) => `${badge.id}:${badge.tier}`;

// Badges each player earned with this game: in the history with it, and not without it
// (a game dated in the past must not announce badges the player already had).
const newBadgesForGame = async (gameId, viewer) => {
    const { allGames, tournaments, isVisible } = await badgeContext(viewer);
    const game = allGames.find((entry) => entry.id === gameId);
    if (!game) {
        return [];
    }
    const others = allGames.filter((entry) => entry.id !== gameId);
    // Nothing after the game (the usual case of recording it now): the badges it earned are
    // the tiers it reached, with no need to replay the history without it.
    const latest =
        allGames.at(-1) === game &&
        tournaments.every((entry) => new Date(entry.finishedAt) < new Date(game.playedAt));
    const earned = game.participants
        .filter((participant) => participant.result)
        .map((participant) => {
            const playerId = participant.playerId;
            const options = { tournaments, isVisible };
            const before = latest
                ? null
                : new Set(
                      computeBadges(gamesOf(others, playerId), playerId, {
                          ...options,
                          allGames: others,
                      }).history.map(tierKey)
                  );
            const badges = computeBadges(gamesOf(allGames, playerId), playerId, {
                ...options,
                allGames,
            })
                .history.filter((badge) =>
                    before ? !before.has(tierKey(badge)) : badge.gameId === gameId
                )
                .map(({ id, tier, icon, group, context }) => ({
                    id,
                    tier,
                    icon,
                    group,
                    ...(context ? { context } : {}),
                }));
            return { playerId, badges };
        })
        .filter((entry) => entry.badges.length);
    return attachPlayers(earned, { viewer });
};

module.exports = { loadTournamentResults, badgeContext, newBadgesForGame };

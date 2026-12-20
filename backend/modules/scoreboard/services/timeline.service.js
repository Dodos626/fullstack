const { sequelize, ScoreboardLeaderboard } = require('../../../models');
const { isEditor, loadStatGames } = require('./shared');

// Every completed game of the club, loaded once and kept in memory. Each use first checks a
// cheap fingerprint of the tables the games are built from, so saves made anywhere (games,
// tournaments, leaderboard settings) reload it on the next request without explicit calls.
const FINGERPRINT_SQL = `SELECT concat_ws('|',
    (SELECT concat(count(*), '@', max("updatedAt")) FROM "ScoreboardGames"),
    (SELECT concat(count(*), '@', max("updatedAt")) FROM "ScoreboardGameParticipants"),
    (SELECT concat(count(*), '@', max("updatedAt")) FROM "ScoreboardLeaderboards"),
    (SELECT concat(count(*), '@', max("updatedAt")) FROM "ScoreboardTournaments")
) AS print`;

let version = 0;
let cache = null;
let loading = null;

const invalidateTimeline = () => {
    version += 1;
    cache = null;
};

const fingerprint = async () => {
    const [row] = await sequelize.query(FINGERPRINT_SQL, { type: sequelize.QueryTypes.SELECT });
    return `${version}:${row.print}`;
};

const build = async (print) => {
    const [games, leaderboards] = await Promise.all([
        loadStatGames({}),
        ScoreboardLeaderboard.findAll({
            attributes: ['id', 'slug', 'name', 'gameType', 'format', 'active'],
            order: [['id', 'ASC']],
        }),
    ]);
    return {
        print,
        games,
        leaderboards: new Map(
            leaderboards.map((leaderboard) => [leaderboard.id, leaderboard.get({ plain: true })])
        ),
    };
};

// { games (oldest first), leaderboards: Map id → { id, slug, name, gameType, format, active } }.
// Treat the result as read-only: it is shared between requests.
const loadTimeline = async () => {
    const print = await fingerprint();
    if (cache?.print === print) {
        return cache;
    }
    if (!loading || loading.print !== print) {
        const started = version;
        const promise = build(print).then(
            (timeline) => {
                if (loading?.promise === promise) {
                    loading = null;
                }
                // An invalidation while loading means the result may already be stale.
                if (started === version) {
                    cache = timeline;
                }
                return timeline;
            },
            (error) => {
                if (loading?.promise === promise) {
                    loading = null;
                }
                throw error;
            }
        );
        loading = { print, promise };
    }
    return loading.promise;
};

// Leaderboard ids the viewer can see: every one for members, active ones for everyone else.
const visibleLeaderboardIds = (viewer, leaderboards) =>
    new Set(
        [...leaderboards.values()]
            .filter((leaderboard) => isEditor(viewer) || leaderboard.active)
            .map((leaderboard) => leaderboard.id)
    );

// Completed games on leaderboards the viewer can see, oldest first.
const visibleGames = (timeline, viewer) => {
    if (isEditor(viewer)) {
        return timeline.games;
    }
    const ids = visibleLeaderboardIds(viewer, timeline.leaderboards);
    return timeline.games.filter((game) => ids.has(game.leaderboardId));
};

const gamesOf = (games, playerId) =>
    games.filter((game) => game.participants.some((entry) => entry.playerId === playerId));

module.exports = {
    invalidateTimeline,
    loadTimeline,
    visibleLeaderboardIds,
    visibleGames,
    gamesOf,
};

const { Op } = require('sequelize');
const {
    sequelize,
    ScoreboardPlace,
    ScoreboardLeaderboard,
    ScoreboardTournament,
    ScoreboardGame,
} = require('../../../models');
const {
    isEditor,
    serializeLeaderboard,
    serializeGame,
    gameIncludes,
    audit,
    plain,
} = require('./shared');

// The app serves a single club. Its row lives in ScoreboardPlaces so the schema can
// grow back into several clubs later; nothing outside this file needs to know that.
const CLUB = {
    slug: 'lesxi-filon-fantastikou',
    name: 'Λέσχη Φίλων Φανταστικού',
};

let cachedId = null;

const getClub = async (options = {}) => {
    if (cachedId) {
        const club = await ScoreboardPlace.findByPk(cachedId, options);
        if (club) {
            return club;
        }
        cachedId = null;
    }

    const [club] = await ScoreboardPlace.findOrCreate({
        where: { slug: CLUB.slug },
        defaults: { name: CLUB.name, active: true },
        ...options,
    });
    cachedId = club.id;
    return club;
};

const serializeClub = (club) => ({
    name: club.name,
    description: club.description,
    location: club.location,
});

const getOverview = async (viewer) => {
    const club = await getClub();
    const leaderboards = await ScoreboardLeaderboard.findAll({
        where: { placeId: club.id, ...(isEditor(viewer) ? {} : { active: true }) },
        order: [
            ['active', 'DESC'],
            ['gameType', 'ASC'],
            ['name', 'ASC'],
        ],
    });
    const ids = leaderboards.map((leaderboard) => leaderboard.id);

    const [gameStats, tournaments, recentGames] = ids.length
        ? await Promise.all([
              sequelize.query(
                  `SELECT g."leaderboardId", COUNT(DISTINCT g.id) AS games,
                          COUNT(DISTINCT p."playerId") AS players, MAX(g."playedAt") AS "lastPlayedAt"
                   FROM "ScoreboardGames" g
                   LEFT JOIN "ScoreboardGameParticipants" p ON p."gameId" = g.id
                   WHERE g."leaderboardId" IN (:ids) AND g.status = 'completed'
                   GROUP BY g."leaderboardId"`,
                  { replacements: { ids }, type: sequelize.QueryTypes.SELECT }
              ),
              ScoreboardTournament.findAll({
                  where: {
                      leaderboardId: { [Op.in]: ids },
                      status: { [Op.in]: isEditor(viewer) ? ['live', 'draft'] : ['live'] },
                  },
                  order: [['startsAt', 'DESC']],
              }),
              ScoreboardGame.findAll({
                  where: { leaderboardId: { [Op.in]: ids }, status: 'completed' },
                  include: gameIncludes(),
                  order: [
                      ['playedAt', 'DESC'],
                      ['id', 'DESC'],
                  ],
                  limit: 8,
              }),
          ])
        : [[], [], []];

    const statsById = new Map(gameStats.map((row) => [row.leaderboardId, row]));
    const byId = new Map(leaderboards.map((entry) => [entry.id, entry]));

    return {
        club: serializeClub(club),
        tags: [...new Set(leaderboards.flatMap((leaderboard) => leaderboard.tags || []))].sort(),
        leaderboards: leaderboards.map((leaderboard) => {
            const stats = statsById.get(leaderboard.id);
            return {
                ...serializeLeaderboard(leaderboard),
                gameCount: Number(stats?.games || 0),
                playerCount: Number(stats?.players || 0),
                lastPlayedAt: stats?.lastPlayedAt || null,
            };
        }),
        tournaments: tournaments.map((tournament) => ({
            id: tournament.id,
            name: tournament.name,
            status: tournament.status,
            currentRound: tournament.currentRound,
            startsAt: tournament.startsAt,
            leaderboard: {
                id: tournament.leaderboardId,
                name: byId.get(tournament.leaderboardId)?.name,
                slug: byId.get(tournament.leaderboardId)?.slug,
            },
        })),
        recentGames: recentGames.map((game) => serializeGame(game)),
    };
};

const updateClub = async (req, input) =>
    sequelize.transaction(async (transaction) => {
        const club = await getClub({ transaction });
        const before = plain(club);
        await club.update(input, { transaction });
        await audit(req, transaction, {
            action: 'update',
            entityType: 'club',
            entityId: club.id,
            summary: club.name,
            before,
            after: plain(club),
        });
        return serializeClub(club);
    });

module.exports = { CLUB, getClub, getOverview, updateClub };

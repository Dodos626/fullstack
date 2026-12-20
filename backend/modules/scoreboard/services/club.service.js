const { Op } = require('sequelize');
const {
    sequelize,
    ScoreboardPlace,
    ScoreboardLeaderboard,
    ScoreboardTournament,
    ScoreboardGame,
    ScoreboardPlayer,
} = require('../../../models');
const { isEditor, serializeLeaderboard, audit, plain, canManage } = require('./shared');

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

    const [tournaments, self] = await Promise.all([
        ids.length
            ? ScoreboardTournament.findAll({
                  where: { leaderboardId: { [Op.in]: ids }, status: 'live' },
                  order: [['startsAt', 'DESC']],
              })
            : [],
        viewer ? ScoreboardPlayer.findOne({ where: { userId: viewer.id } }) : null,
    ]);
    const byId = new Map(leaderboards.map((entry) => [entry.id, entry]));
    const tables =
        self && tournaments.length
            ? await ScoreboardGame.findAll({
                  where: {
                      [Op.or]: tournaments.map((event) => ({
                          tournamentId: event.id,
                          round: event.currentRound,
                      })),
                  },
                  attributes: ['id', 'tournamentId', 'tableNumber', 'status', 'meta'],
                  include: [
                      {
                          association: 'participants',
                          attributes: ['playerId'],
                          include: [
                              { association: 'player', attributes: ['firstName', 'lastName'] },
                          ],
                      },
                  ],
              })
            : [];
    const personal = (event) => {
        const round = tables.filter((table) => table.tournamentId === event.id);
        const mine =
            self && round.find((table) => table.participants.some((p) => p.playerId === self.id));
        if (mine) {
            const report = mine.meta?.report;
            return {
                kind: 'player',
                table: mine.tableNumber,
                opponents: mine.participants
                    .filter((p) => p.playerId !== self.id)
                    .map((p) => `${p.player.firstName} ${p.player.lastName}`.trim()),
                state:
                    mine.status === 'completed'
                        ? 'completed'
                        : !report || report.disputed
                          ? 'report'
                          : report.reportedBy === self.id
                            ? 'waiting'
                            : 'confirm',
            };
        }
        if (self && event.meta?.pairings?.[event.currentRound]?.byes?.includes(self.id))
            return { kind: 'bye' };
        if (canManage(viewer, event)) return { kind: 'organiser' };
        return null;
    };

    return {
        club: serializeClub(club),
        tags: [...new Set(leaderboards.flatMap((leaderboard) => leaderboard.tags || []))].sort(),
        leaderboards: leaderboards.map(serializeLeaderboard),
        tournaments: tournaments.map((tournament) => ({
            id: tournament.id,
            name: tournament.name,
            status: tournament.status,
            currentRound: tournament.currentRound,
            startsAt: tournament.startsAt,
            personal: personal(tournament),
            leaderboard: {
                id: tournament.leaderboardId,
                name: byId.get(tournament.leaderboardId)?.name,
                slug: byId.get(tournament.leaderboardId)?.slug,
            },
        })),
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

const { Op } = require('sequelize');
const {
    sequelize,
    ScoreboardPlace,
    ScoreboardLeaderboard,
    ScoreboardTournament,
    ScoreboardGame,
    ScoreboardPlayer,
    ScoreboardTournamentPlayer,
} = require('../../../models');
const {
    isEditor,
    serializeLeaderboard,
    audit,
    plain,
    canManage,
    attachPlayers,
} = require('./shared');
const { playerOfMonth } = require('../scoreboard.month');
const { monthOf, monthRange, previousMonth } = require('../scoreboard.time');
const { signupOf, signupBlock, isPublicDraft } = require('../scoreboard.signup');

// Upcoming: draft tournaments from earlier today up to two weeks ahead.
const UPCOMING_DAYS = 14;
const UPCOMING_GRACE_HOURS = 12;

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

    const now = Date.now();
    const [tournaments, drafts, self, lastFinished] = await Promise.all([
        ids.length
            ? ScoreboardTournament.findAll({
                  where: { leaderboardId: { [Op.in]: ids }, status: 'live' },
                  order: [['startsAt', 'DESC']],
              })
            : [],
        ids.length
            ? ScoreboardTournament.findAll({
                  where: {
                      leaderboardId: { [Op.in]: ids },
                      status: 'draft',
                      startsAt: {
                          [Op.gte]: new Date(now - UPCOMING_GRACE_HOURS * 3_600_000),
                          [Op.lte]: new Date(now + UPCOMING_DAYS * 86_400_000),
                      },
                  },
                  order: [['startsAt', 'ASC']],
              })
            : [],
        viewer ? ScoreboardPlayer.findOne({ where: { userId: viewer.id } }) : null,
        // The latest finished tournament, for "Show me" links to final results.
        ids.length
            ? ScoreboardTournament.findOne({
                  where: { leaderboardId: { [Op.in]: ids }, status: 'finished' },
                  attributes: ['id'],
                  order: [['finishedAt', 'DESC NULLS LAST']],
              })
            : null,
    ]);
    // Members see every draft; everyone else only those open for sign-up.
    const upcoming = drafts.filter((event) => isEditor(viewer) || isPublicDraft(event));
    const entries = upcoming.length
        ? await ScoreboardTournamentPlayer.findAll({
              where: { tournamentId: { [Op.in]: upcoming.map((event) => event.id) } },
              attributes: ['tournamentId', 'playerId'],
          })
        : [];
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
        lastFinishedId: lastFinished?.id ?? null,
        upcoming: upcoming.map((event) => {
            const players = entries.filter((entry) => entry.tournamentId === event.id);
            const leaderboard = byId.get(event.leaderboardId);
            return {
                id: event.id,
                name: event.name,
                kind: event.kind,
                startsAt: event.startsAt,
                entrants: players.length,
                leaderboard: {
                    id: event.leaderboardId,
                    name: leaderboard?.name,
                    slug: leaderboard?.slug,
                    gameType: leaderboard?.gameType,
                    format: leaderboard?.format,
                },
                signup: {
                    ...signupOf(event),
                    entered: Boolean(self && players.some((entry) => entry.playerId === self.id)),
                    blocked: viewer ? signupBlock(event, { player: self }) : 'login',
                },
            };
        }),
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

// Player of the month across the leaderboards the viewer can see: last month's result and
// this month so far. Only those two months' games are loaded.
const getPlayerOfMonth = async (viewer, now = new Date()) => {
    const current = monthOf(now);
    const last = previousMonth(current);
    const club = await getClub();
    const leaderboards = await ScoreboardLeaderboard.findAll({
        where: { placeId: club.id, ...(isEditor(viewer) ? {} : { active: true }) },
        attributes: ['id'],
    });
    const games = leaderboards.length
        ? (
              await ScoreboardGame.findAll({
                  where: {
                      status: 'completed',
                      leaderboardId: { [Op.in]: leaderboards.map((entry) => entry.id) },
                      playedAt: {
                          [Op.gte]: monthRange(last).from,
                          [Op.lt]: monthRange(current).to,
                      },
                  },
                  attributes: ['id', 'playedAt'],
                  include: [{ association: 'participants', attributes: ['playerId', 'result'] }],
              })
          ).map((game) => game.get({ plain: true }))
        : [];
    const top = async (month, count) => ({
        month,
        players: await attachPlayers(playerOfMonth(games, month).slice(0, count), { viewer }),
    });
    return { last: await top(last, 3), current: await top(current, 3) };
};

module.exports = { CLUB, getClub, getOverview, updateClub, getPlayerOfMonth };

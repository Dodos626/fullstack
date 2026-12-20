const bcrypt = require('bcrypt');
const { createPasswordReset } = require('../../auth/auth.service');
const { Op } = require('sequelize');
const {
    sequelize,
    User,
    ScoreboardPlayer,
    ScoreboardLeaderboard,
    ScoreboardGame,
    ScoreboardGameParticipant,
    ScoreboardTournament,
    ScoreboardTournamentPlayer,
    ScoreboardAuditLog,
} = require('../../../models');
const {
    computeStandings,
    computeHeadToHead,
    computeFieldStats,
    computeRivalry,
    computePlayerInsights,
    pickRivals,
} = require('../scoreboard.stats');
const { computeBadges } = require('../scoreboard.badges');
const {
    computeSummary,
    yearsPlayed,
    tournamentFinish,
    summarizeTournaments,
} = require('../scoreboard.summary');
const { yearOf, yearRange } = require('../scoreboard.time');
const { HttpError, notFound } = require('../scoreboard.errors');
const {
    isEditor,
    assertCanManage,
    assertCanEditPlayer,
    serializePlayer,
    serializeGame,
    gameIncludes,
    matchesFilter,
    attachPlayers,
    audit,
    plain,
    isUniqueError,
} = require('./shared');
const { statFieldKeys } = require('./leaderboards.service');
const { getTournament } = require('./tournaments.service');
const { badgeContext } = require('./badges.service');
const { completedChallenges } = require('./challenges.service');
const {
    loadTimeline,
    visibleLeaderboardIds,
    visibleGames,
    gamesOf,
} = require('./timeline.service');

// The visible leaderboards among the given games', in id order.
const leaderboardsOf = (timeline, games, viewer) => {
    const visible = visibleLeaderboardIds(viewer, timeline.leaderboards);
    const ids = new Set(games.map((game) => game.leaderboardId));
    return [...timeline.leaderboards.values()].filter(
        (leaderboard) => ids.has(leaderboard.id) && visible.has(leaderboard.id)
    );
};

const searchPlayers = async (viewer, { q }) => {
    const where = {};
    const term = q?.trim();

    if (term) {
        where[Op.or] = [
            { username: { [Op.iLike]: `%${term}%` } },
            { firstName: { [Op.iLike]: `%${term}%` } },
            { lastName: { [Op.iLike]: `%${term}%` } },
        ];
    }

    const players = await ScoreboardPlayer.findAll({
        where,
        include: [{ association: 'user', attributes: ['email', 'role'] }],
        order: [
            ['firstName', 'ASC'],
            ['lastName', 'ASC'],
        ],
        limit: term ? 50 : 500,
    });

    return players.map((player) => serializePlayer(player, { viewer }));
};

const createPlayer = async (req, input) =>
    sequelize.transaction(async (transaction) => {
        try {
            const player = await ScoreboardPlayer.create(
                {
                    username: input.username,
                    firstName: input.firstName,
                    lastName: input.lastName,
                    createdById: req.user.id,
                },
                { transaction }
            );

            await audit(req, transaction, {
                action: 'create',
                entityType: 'player',
                entityId: player.id,
                summary: player.username,
                after: plain(player),
            });
            return serializePlayer(player, { viewer: req.user });
        } catch (error) {
            if (isUniqueError(error)) {
                throw new HttpError(409, 'That username is already taken');
            }
            throw error;
        }
    });

const updatePlayer = async (req, id, input) =>
    sequelize.transaction(async (transaction) => {
        const player = await ScoreboardPlayer.findByPk(id, {
            include: [{ association: 'user' }],
            transaction,
        });

        if (!player) {
            throw notFound('Player');
        }

        assertCanEditPlayer(req.user, player);
        const before = plain(player);
        delete before.user;

        try {
            await player.update(input, { transaction });

            if (input.username && player.user) {
                await player.user.update({ username: input.username }, { transaction });
            }
        } catch (error) {
            if (isUniqueError(error)) {
                throw new HttpError(409, 'That username is already taken');
            }
            throw error;
        }

        const after = plain(player);
        delete after.user;
        await audit(req, transaction, {
            action: 'update',
            entityType: 'player',
            entityId: player.id,
            summary: player.username,
            before,
            after,
        });
        return serializePlayer(player, { viewer: req.user });
    });

const getPlayerProfile = async (username, viewer) => {
    const player = await ScoreboardPlayer.findOne({
        where: { username: username.toLowerCase() },
        include: [{ association: 'user', attributes: ['email', 'role'] }],
    });

    if (!player) {
        throw notFound('Player');
    }

    const context = await badgeContext(viewer);
    const { timeline } = context;
    const allGames = gamesOf(timeline.games, player.id);
    const visible = leaderboardsOf(timeline, allGames, viewer);
    const visibleIds = new Set(visible.map((leaderboard) => leaderboard.id));
    const games = allGames.filter((game) => visibleIds.has(game.leaderboardId));

    const perLeaderboard = visible.map((leaderboard) => {
        const standings = computeStandings(
            timeline.games.filter((game) => game.leaderboardId === leaderboard.id)
        );
        const row = standings.find((entry) => entry.playerId === player.id);
        return {
            leaderboard: {
                id: leaderboard.id,
                slug: leaderboard.slug,
                name: leaderboard.name,
                gameType: leaderboard.gameType,
                format: leaderboard.format,
            },
            rank: row?.rank ?? null,
            of: standings.length,
            ...(row || {}),
        };
    });

    const overall = computeStandings(games).find((row) => row.playerId === player.id) || null;
    const headToHead = computeHeadToHead(games, player.id);
    const rivals = pickRivals(headToHead);
    const rivalIds = [rivals.nemesis, rivals.favouriteOpponent, rivals.mostPlayed].filter(Boolean);
    const [withPlayers, rivalPlayers] = await Promise.all([
        attachPlayers(headToHead.slice(0, 30), { viewer }),
        attachPlayers(rivalIds, { viewer }),
    ]);
    const rivalById = new Map(rivalPlayers.map((entry) => [entry.playerId, entry]));
    const rival = (entry) => (entry ? rivalById.get(entry.playerId) : null);
    const recent = games.length
        ? await ScoreboardGame.findAll({
              where: { id: { [Op.in]: games.slice(-10).map((game) => game.id) } },
              include: gameIncludes(),
              order: [
                  ['playedAt', 'DESC'],
                  ['id', 'DESC'],
              ],
          })
        : [];

    return {
        player: serializePlayer(player, { viewer }),
        overall,
        badges: computeBadges(allGames, player.id, context),
        challenges: await completedChallenges(player.id, viewer),
        leaderboards: perLeaderboard.sort((a, b) => (b.games || 0) - (a.games || 0)),
        headToHead: withPlayers,
        rivals: {
            nemesis: rival(rivals.nemesis),
            favouriteOpponent: rival(rivals.favouriteOpponent),
            mostPlayed: rival(rivals.mostPlayed),
        },
        insights: computePlayerInsights(games, player.id),
        stats: computeFieldStats(games, { ...statFieldKeys(visible), playerId: player.id }),
        recentGames: recent.map((game) => serializeGame(game)),
    };
};

const findPlayer = async (username) => {
    const player = await ScoreboardPlayer.findOne({ where: { username: username.toLowerCase() } });
    if (!player) {
        throw notFound('Player');
    }
    return player;
};

// Rivalry between two players, optionally narrowed to one leaderboard, one game type,
// or one game field value (e.g. a board game title).
const getRivalry = async (usernameA, usernameB, viewer, query) => {
    const [a, b] = await Promise.all([findPlayer(usernameA), findPlayer(usernameB)]);

    if (a.id === b.id) {
        throw new HttpError(400, 'Pick two different players');
    }

    const timeline = await loadTimeline();
    const shared = gamesOf(gamesOf(timeline.games, a.id), b.id);
    const visible = leaderboardsOf(timeline, shared, viewer);
    const visibleIds = new Set(visible.map((leaderboard) => leaderboard.id));
    const scoped = shared.filter((game) => visibleIds.has(game.leaderboardId));
    const filtered = scoped.filter(
        (game) =>
            (!query.leaderboardId || game.leaderboardId === query.leaderboardId) &&
            (!query.gameType || game.leaderboard.gameType === query.gameType) &&
            matchesFilter(game, query.filterKey, query.filterValue)
    );
    const inScope = query.leaderboardId
        ? visible.filter((leaderboard) => leaderboard.id === query.leaderboardId)
        : query.gameType
          ? visible.filter((leaderboard) => leaderboard.gameType === query.gameType)
          : visible;
    const fieldKeys = statFieldKeys(inScope);
    const rivalry = computeRivalry(filtered, a.id, b.id, fieldKeys);
    const recent = rivalry.timeline.length
        ? await ScoreboardGame.findAll({
              where: {
                  id: { [Op.in]: rivalry.timeline.slice(0, 10).map((entry) => entry.gameId) },
              },
              include: gameIncludes(),
              order: [
                  ['playedAt', 'DESC'],
                  ['id', 'DESC'],
              ],
          })
        : [];
    const filterValues = computeFieldStats(scoped, {
        gameFieldKeys: statFieldKeys(visible).gameFieldKeys,
    });

    return {
        a: serializePlayer(a, { viewer }),
        b: serializePlayer(b, { viewer }),
        // Options for narrowing the comparison on the client.
        scopes: {
            leaderboards: visible.map((leaderboard) => ({
                id: leaderboard.id,
                name: leaderboard.name,
                gameType: leaderboard.gameType,
                format: leaderboard.format,
                games: scoped.filter((game) => game.leaderboardId === leaderboard.id).length,
            })),
            gameTypes: [...new Set(visible.map((leaderboard) => leaderboard.gameType))],
            values: filterValues,
        },
        ...rivalry,
        byLeaderboard: rivalry.byLeaderboard.map((entry) => {
            const leaderboard = visible.find((item) => item.id === entry.leaderboardId);
            return { ...entry, name: leaderboard?.name, gameType: leaderboard?.gameType };
        }),
        recentGames: recent.map((game) => serializeGame(game)),
    };
};

// Admin-only: gives a player a login (scoreboard member) or updates its password and email.
const setPlayerAccount = async (req, id, input) =>
    sequelize.transaction(async (transaction) => {
        const player = await ScoreboardPlayer.findByPk(id, {
            include: [{ association: 'user' }],
            transaction,
        });

        if (!player) {
            throw notFound('Player');
        }

        if (
            player.user &&
            player.user.id === req.user.id &&
            input.role &&
            input.role !== req.user.role
        ) {
            throw new HttpError(409, 'You cannot change your own role');
        }

        try {
            if (!player.user) {
                if (!input.password) {
                    throw new HttpError(400, 'A password is required to create a login');
                }

                const existing = await User.findOne({
                    where: { username: player.username },
                    transaction,
                });

                if (existing) {
                    const linked = await ScoreboardPlayer.count({
                        where: { userId: existing.id },
                        transaction,
                    });
                    if (linked) {
                        throw new HttpError(409, 'That username already belongs to another login');
                    }
                    await existing.update(
                        {
                            passwordHash: await bcrypt.hash(input.password, 10),
                            ...(input.email !== undefined ? { email: input.email } : {}),
                            role:
                                existing.role === 'admin' ? 'admin' : (input.role ?? 'scoreboard'),
                            refreshTokenHash: null,
                        },
                        { transaction }
                    );
                    await player.update({ userId: existing.id }, { transaction });
                } else {
                    const user = await User.create(
                        {
                            username: player.username,
                            email: input.email ?? null,
                            passwordHash: await bcrypt.hash(input.password, 10),
                            role: input.role ?? 'scoreboard',
                        },
                        { transaction }
                    );
                    await player.update({ userId: user.id }, { transaction });
                }
            } else {
                await player.user.update(
                    {
                        ...(input.password
                            ? {
                                  passwordHash: await bcrypt.hash(input.password, 10),
                                  refreshTokenHash: null,
                              }
                            : {}),
                        ...(input.email !== undefined ? { email: input.email } : {}),
                        // The site admin keeps its role; others switch between member and admin.
                        ...(input.role && player.user.role !== 'admin' ? { role: input.role } : {}),
                    },
                    { transaction }
                );
            }
        } catch (error) {
            if (isUniqueError(error)) {
                throw new HttpError(409, 'That email is already used by another login');
            }
            throw error;
        }

        await audit(req, transaction, {
            action: 'account',
            entityType: 'player',
            entityId: player.id,
            summary: `${player.username}: login ${input.password ? 'password set' : 'updated'}${input.role ? ` (${input.role})` : ''}`,
        });

        const refreshed = await ScoreboardPlayer.findByPk(id, {
            include: [{ association: 'user', attributes: ['email', 'role'] }],
            transaction,
        });
        return serializePlayer(refreshed, { viewer: req.user });
    });

// Any logged-in member changes their own password; the current session stays valid.
const changeOwnPassword = async (req, { currentPassword, newPassword }) =>
    sequelize.transaction(async (transaction) => {
        const user = await User.findByPk(req.user.id, { transaction });

        if (!user) {
            throw notFound('Login');
        }

        if (!user.passwordHash || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
            throw new HttpError(400, 'Current password is wrong');
        }

        await user.update({ passwordHash: await bcrypt.hash(newPassword, 10) }, { transaction });

        const player = await ScoreboardPlayer.findOne({
            where: { userId: user.id },
            attributes: ['id', 'username'],
            transaction,
        });
        await audit(req, transaction, {
            action: 'account',
            entityType: player ? 'player' : 'user',
            entityId: player ? player.id : user.id,
            summary: `${player?.username || user.username}: password changed`,
        });
        return { changed: true };
    });

const createPlayerPasswordReset = async (req, id) => {
    let result;
    await sequelize.transaction(async (transaction) => {
        const player = await ScoreboardPlayer.findByPk(id, {
            include: [{ association: 'user' }],
            transaction,
        });
        if (!player?.user) throw notFound('Login');
        const reset = await createPasswordReset(player.user.id, { transaction });
        await audit(req, transaction, {
            action: 'account',
            entityType: 'player',
            entityId: player.id,
            summary: `${player.username}: password reset code generated`,
        });
        result = { ...reset, username: player.username };
    });
    return result;
};

const removePlayerAccount = async (req, id) =>
    sequelize.transaction(async (transaction) => {
        const player = await ScoreboardPlayer.findByPk(id, {
            include: [{ association: 'user' }],
            transaction,
        });

        if (!player?.user) {
            throw notFound('Login');
        }

        if (player.user.role === 'admin') {
            throw new HttpError(409, 'Admin logins cannot be removed here');
        }

        if (player.user.id === req.user.id) {
            throw new HttpError(409, 'You cannot remove your own login');
        }

        const user = player.user;
        await player.update({ userId: null }, { transaction });
        await user.destroy({ transaction });
        await audit(req, transaction, {
            action: 'account',
            entityType: 'player',
            entityId: player.id,
            summary: `${player.username}: login removed`,
        });
        return serializePlayer(player, { viewer: req.user });
    });

// Removes a player who has no recorded games (games keep their history, so players
// with games are kept). Members can delete the players they created.
const deletePlayer = async (req, id) =>
    sequelize.transaction(async (transaction) => {
        const player = await ScoreboardPlayer.findByPk(id, { transaction });

        if (!player) {
            throw notFound('Player');
        }

        assertCanManage(req.user, player, 'this player');

        if (player.userId) {
            throw new HttpError(409, 'Remove the login before deleting this player');
        }

        const games = await ScoreboardGameParticipant.count({
            where: { playerId: id },
            transaction,
        });

        if (games > 0) {
            throw new HttpError(409, 'This player has recorded games and cannot be deleted');
        }

        await ScoreboardTournamentPlayer.destroy({ where: { playerId: id }, transaction });
        await audit(req, transaction, {
            action: 'delete',
            entityType: 'player',
            entityId: player.id,
            summary: player.username,
            before: plain(player),
        });
        await player.destroy({ transaction });
    });

const listAudit = async ({ page, pageSize }) => {
    const { rows, count } = await ScoreboardAuditLog.findAndCountAll({
        where: {},
        order: [['createdAt', 'DESC']],
        limit: pageSize,
        offset: (page - 1) * pageSize,
    });
    const userIds = [...new Set(rows.map((row) => row.userId).filter(Boolean))];
    const users = userIds.length
        ? await User.findAll({
              where: { id: { [Op.in]: userIds } },
              attributes: ['id', 'username'],
          })
        : [];
    const names = new Map(users.map((user) => [user.id, user.username]));

    return {
        entries: rows.map((row) => ({
            id: row.id,
            action: row.action,
            entityType: row.entityType,
            entityId: row.entityId,
            summary: row.summary,
            before: row.before,
            after: row.after,
            createdAt: row.createdAt,
            user: row.userId ? names.get(row.userId) || `#${row.userId}` : null,
        })),
        page,
        pageSize,
        total: count,
    };
};

// Tournaments the player entered that started in the club year `year`; finished ones are placed.
const yearTournaments = async (player, viewer, year) => {
    const entries = await ScoreboardTournamentPlayer.findAll({
        where: { playerId: player.id },
        attributes: ['tournamentId'],
    });
    const ids = entries.map((entry) => entry.tournamentId);
    const tournaments = ids.length
        ? await ScoreboardTournament.findAll({
              where: {
                  id: { [Op.in]: ids },
                  startsAt: { [Op.gte]: yearRange(year).from, [Op.lt]: yearRange(year).to },
                  ...(isEditor(viewer) ? {} : { status: { [Op.ne]: 'draft' } }),
              },
              include: [
                  { model: ScoreboardLeaderboard, as: 'leaderboard', attributes: ['active'] },
              ],
              attributes: ['id', 'name', 'status', 'startsAt'],
          })
        : [];
    const visible = tournaments.filter(
        (tournament) =>
            (isEditor(viewer) || tournament.leaderboard?.active) &&
            yearOf(tournament.startsAt) === year
    );
    const events = await Promise.all(
        visible.map(async (tournament) => {
            const finished = tournament.status === 'finished';
            return {
                id: tournament.id,
                name: tournament.name,
                finished,
                finish: finished
                    ? tournamentFinish(await getTournament(tournament.id, viewer), player.id)
                    : null,
            };
        })
    );
    return summarizeTournaments(events);
};

// Year in review for one player; `year` defaults to the latest year with games.
const getPlayerSummary = async (username, viewer, { year } = {}) => {
    const player = await findPlayer(username);
    const context = await badgeContext(viewer);
    const ownGames = gamesOf(context.allGames, player.id);
    const games = gamesOf(visibleGames(context.timeline, viewer), player.id);
    const years = yearsPlayed(games, player.id);
    const currentYear = yearOf(new Date());
    const selected = year || (years.includes(currentYear) ? currentYear : years[0] || currentYear);
    const summary = computeSummary(games, player.id, selected, {
        ...context,
        badgeGames: ownGames,
    });
    const rivalIds = [
        summary.mostPlayedOpponent,
        summary.nemesis,
        summary.favouriteOpponent,
    ].filter(Boolean);
    const withPlayers = await attachPlayers(rivalIds, { viewer });
    const rival = (entry) =>
        entry ? withPlayers.find((item) => item.playerId === entry.playerId) || null : null;

    return {
        player: serializePlayer(player, { viewer }),
        years: years.length ? years : [selected],
        ...summary,
        mostPlayedOpponent: rival(summary.mostPlayedOpponent),
        nemesis: rival(summary.nemesis),
        favouriteOpponent: rival(summary.favouriteOpponent),
        tournaments: await yearTournaments(player, viewer, selected),
    };
};

module.exports = {
    getPlayerSummary,
    searchPlayers,
    createPlayer,
    updatePlayer,
    getPlayerProfile,
    getRivalry,
    setPlayerAccount,
    changeOwnPassword,
    createPlayerPasswordReset,
    removePlayerAccount,
    deletePlayer,
    listAudit,
};

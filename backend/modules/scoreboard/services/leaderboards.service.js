const { Op } = require('sequelize');
const {
    sequelize,
    ScoreboardLeaderboard,
    ScoreboardGame,
    ScoreboardTournament,
} = require('../../../models');
const { getGame, getFormat, fieldsForFormat } = require('../games');
const {
    computeStandings,
    computeFieldStats,
    computeLeaderboardInsights,
} = require('../scoreboard.stats');
const { HttpError, notFound } = require('../scoreboard.errors');
const {
    isEditor,
    serializeLeaderboard,
    serializeGame,
    gameIncludes,
    matchesFilter,
    loadStatGames,
    attachPlayers,
    audit,
    plain,
    resolveSlug,
} = require('./shared');
const { getClub } = require('./club.service');

const attachRivalryPlayers = async (rivalries, viewer) => {
    const withA = await attachPlayers(
        rivalries.map((entry) => ({ ...entry, playerId: entry.aId })),
        { viewer }
    );
    const withB = await attachPlayers(
        rivalries.map((entry) => ({ playerId: entry.bId })),
        { viewer }
    );
    return withA.map((entry, index) => {
        const { player, ...rest } = entry;
        delete rest.playerId;
        return { ...rest, a: player, b: withB[index].player };
    });
};

const metaEquals = (alias, key, value) =>
    sequelize.where(
        sequelize.fn('lower', sequelize.literal(`"${alias}"."meta"->>${sequelize.escape(key)}`)),
        value.toLowerCase()
    );

const statFieldKeys = (leaderboards) => {
    const gameFieldKeys = new Set();
    const participantFieldKeys = new Set();

    for (const leaderboard of leaderboards) {
        const game = getGame(leaderboard.gameType);
        if (!game) {
            continue;
        }

        fieldsForFormat(game.gameFields, leaderboard.format)
            .filter((field) => field.stats)
            .forEach((field) => gameFieldKeys.add(field.key));
        fieldsForFormat(game.participantFields, leaderboard.format)
            .filter((field) => field.stats)
            .forEach((field) => participantFieldKeys.add(field.key));
    }

    return { gameFieldKeys: [...gameFieldKeys], participantFieldKeys: [...participantFieldKeys] };
};

const validateDefinition = (gameType, format, shape) => {
    const game = getGame(gameType);
    const definition = getFormat(gameType, format);

    if (!game) {
        throw new HttpError(400, 'Unknown game type');
    }

    if (!definition) {
        throw new HttpError(400, 'Unknown format for this game');
    }

    if (shape && !definition.shapes.includes(shape)) {
        throw new HttpError(400, 'This format does not support that game shape');
    }

    return definition;
};

const createLeaderboard = async (req, input) =>
    sequelize.transaction(async (transaction) => {
        const place = await getClub({ transaction });
        const definition = validateDefinition(input.gameType, input.format, input.defaultShape);
        const slug = await resolveSlug(ScoreboardLeaderboard, input.slug, input.name, {
            placeId: place.id,
        });
        const leaderboard = await ScoreboardLeaderboard.create(
            {
                ...input,
                placeId: place.id,
                slug,
                tags: [...new Set(input.tags)],
                defaultShape: input.defaultShape || definition.defaultShape,
                pointsConfig: input.pointsConfig || definition.points,
                createdById: req.user.id,
            },
            { transaction }
        );
        await audit(req, transaction, {
            action: 'create',
            entityType: 'leaderboard',
            entityId: leaderboard.id,
            placeId: place.id,
            summary: leaderboard.name,
            after: plain(leaderboard),
        });
        return serializeLeaderboard(leaderboard);
    });

const updateLeaderboard = async (req, id, input) =>
    sequelize.transaction(async (transaction) => {
        const leaderboard = await ScoreboardLeaderboard.findByPk(id, { transaction, lock: true });

        if (!leaderboard) {
            throw notFound('Leaderboard');
        }

        const format = input.format || leaderboard.format;
        const definition = validateDefinition(
            leaderboard.gameType,
            format,
            input.defaultShape || (input.format ? undefined : leaderboard.defaultShape)
        );
        const before = plain(leaderboard);
        const slug =
            input.slug && input.slug !== leaderboard.slug
                ? await resolveSlug(
                      ScoreboardLeaderboard,
                      input.slug,
                      null,
                      { placeId: leaderboard.placeId },
                      leaderboard.id
                  )
                : leaderboard.slug;

        await leaderboard.update(
            {
                ...input,
                slug,
                tags: input.tags ? [...new Set(input.tags)] : leaderboard.tags,
                defaultShape:
                    input.defaultShape ||
                    (definition.shapes.includes(leaderboard.defaultShape)
                        ? leaderboard.defaultShape
                        : definition.defaultShape),
            },
            { transaction }
        );
        await audit(req, transaction, {
            action: 'update',
            entityType: 'leaderboard',
            entityId: leaderboard.id,
            placeId: leaderboard.placeId,
            summary: leaderboard.name,
            before,
            after: plain(leaderboard),
        });
        return serializeLeaderboard(leaderboard);
    });

const findLeaderboard = async (leaderboardSlug, viewer) => {
    const place = await getClub();
    const leaderboard = await ScoreboardLeaderboard.findOne({
        where: { placeId: place.id, slug: leaderboardSlug },
    });

    if (!leaderboard || (!leaderboard.active && !isEditor(viewer))) {
        throw notFound('Leaderboard');
    }

    return { place, leaderboard };
};

const getLeaderboard = async (leaderboardSlug, viewer, query = {}) => {
    const { leaderboard } = await findLeaderboard(leaderboardSlug, viewer);
    const games = (await loadStatGames({ leaderboardId: leaderboard.id })).filter((game) =>
        matchesFilter(game, query.filterKey, query.filterValue)
    );
    const tournaments = await ScoreboardTournament.findAll({
        where: {
            leaderboardId: leaderboard.id,
            ...(isEditor(viewer) ? {} : { status: { [Op.in]: ['live', 'finished'] } }),
        },
        order: [['startsAt', 'DESC']],
        limit: 50,
    });
    const game = getGame(leaderboard.gameType);
    const numericKeys = fieldsForFormat(game?.gameFields || [], leaderboard.format)
        .filter((field) => field.type === 'number')
        .map((field) => field.key);
    const insights = computeLeaderboardInsights(games, { numericKeys });

    return {
        leaderboard: serializeLeaderboard(leaderboard),
        standings: await attachPlayers(computeStandings(games), { viewer }),
        stats: computeFieldStats(games, statFieldKeys([leaderboard])),
        insights: {
            ...insights,
            rivalries: await attachRivalryPlayers(insights.rivalries, viewer),
        },
        totals: {
            games: games.length,
            players: new Set(
                games.flatMap((game) => game.participants.map((entry) => entry.playerId))
            ).size,
        },
        tournaments: tournaments.map((tournament) => ({
            id: tournament.id,
            name: tournament.name,
            kind: tournament.kind,
            status: tournament.status,
            currentRound: tournament.currentRound,
            startsAt: tournament.startsAt,
            finishedAt: tournament.finishedAt,
        })),
    };
};

const listLeaderboardGames = async (leaderboardSlug, viewer, query) => {
    const { leaderboard } = await findLeaderboard(leaderboardSlug, viewer);
    const where = { leaderboardId: leaderboard.id, status: 'completed' };

    if (query.filterKey && query.filterValue) {
        where[Op.and] = [metaEquals('ScoreboardGame', query.filterKey, query.filterValue)];
    }

    const { rows, count } = await ScoreboardGame.findAndCountAll({
        where,
        include: gameIncludes(),
        order: [
            ['playedAt', 'DESC'],
            ['id', 'DESC'],
        ],
        limit: query.pageSize,
        offset: (query.page - 1) * query.pageSize,
        distinct: true,
    });

    return {
        games: rows.map((game) => serializeGame(game)),
        page: query.page,
        pageSize: query.pageSize,
        total: count,
    };
};

// Combined standings across selected leaderboards or all leaderboards sharing a tag.
const getCombinedStandings = async (viewer, query) => {
    const place = await getClub();
    const where = { placeId: place.id, ...(isEditor(viewer) ? {} : { active: true }) };

    if (query.leaderboards.length > 0) {
        where.id = { [Op.in]: query.leaderboards };
    } else if (query.tag) {
        where.tags = { [Op.contains]: [query.tag] };
    }

    const leaderboards = await ScoreboardLeaderboard.findAll({ where, order: [['name', 'ASC']] });
    const games = leaderboards.length
        ? await loadStatGames({ leaderboardId: { [Op.in]: leaderboards.map((entry) => entry.id) } })
        : [];

    return {
        leaderboards: leaderboards.map(serializeLeaderboard),
        standings: await attachPlayers(computeStandings(games), { viewer }),
        stats: computeFieldStats(games, statFieldKeys(leaderboards)),
        totals: {
            games: games.length,
            players: new Set(
                games.flatMap((game) => game.participants.map((entry) => entry.playerId))
            ).size,
        },
    };
};

// Previously entered values for suggest-enabled fields, most used first.
const getSuggestions = async (leaderboardId) => {
    const leaderboard = await ScoreboardLeaderboard.findByPk(leaderboardId);

    if (!leaderboard) {
        throw notFound('Leaderboard');
    }

    const game = getGame(leaderboard.gameType);
    const gameKeys = fieldsForFormat(game?.gameFields || [], leaderboard.format)
        .filter((field) => field.suggest)
        .map((field) => field.key);
    const participantKeys = fieldsForFormat(game?.participantFields || [], leaderboard.format)
        .filter((field) => field.suggest)
        .map((field) => field.key);
    const result = {};

    const query = async (sql, key) =>
        sequelize.query(sql, {
            replacements: { key, gameType: leaderboard.gameType },
            type: sequelize.QueryTypes.SELECT,
        });

    for (const key of gameKeys) {
        const rows = await query(
            `SELECT g.meta->>:key AS value, COUNT(*) AS uses
             FROM "ScoreboardGames" g
             JOIN "ScoreboardLeaderboards" l ON l.id = g."leaderboardId"
             WHERE l."gameType" = :gameType AND g.meta->>:key IS NOT NULL
             GROUP BY 1 ORDER BY uses DESC, value ASC LIMIT 200`,
            key
        );
        result[key] = rows.map((row) => row.value).filter(Boolean);
    }

    for (const key of participantKeys) {
        const rows = await query(
            `SELECT p.meta->>:key AS value, COUNT(*) AS uses
             FROM "ScoreboardGameParticipants" p
             JOIN "ScoreboardGames" g ON g.id = p."gameId"
             JOIN "ScoreboardLeaderboards" l ON l.id = g."leaderboardId"
             WHERE l."gameType" = :gameType AND p.meta->>:key IS NOT NULL
             GROUP BY 1 ORDER BY uses DESC, value ASC LIMIT 200`,
            key
        );
        result[key] = rows.map((row) => row.value).filter(Boolean);
    }

    return result;
};

module.exports = {
    createLeaderboard,
    updateLeaderboard,
    findLeaderboard,
    getLeaderboard,
    listLeaderboardGames,
    getCombinedStandings,
    getSuggestions,
    statFieldKeys,
};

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
    computeBreakdowns,
    fieldStatsOf,
    computeFilterOptions,
    computeLeaderboardInsights,
} = require('../scoreboard.stats');
const { HttpError, notFound } = require('../scoreboard.errors');
const {
    isEditor,
    serializeLeaderboard,
    serializeGame,
    gameIncludes,
    matchesFilter,
    attachPlayers,
    audit,
    plain,
    resolveSlug,
} = require('./shared');
const { getClub } = require('./club.service');
const { leaderboardPoints } = require('../scoreboard.mode');
const { loadTimeline } = require('./timeline.service');

const gamesOn = async (ids) => {
    const wanted = new Set(ids);
    return (await loadTimeline()).games.filter((game) => wanted.has(game.leaderboardId));
};

const attachRivalryPlayers = async (rivalries, viewer) => {
    const players = await attachPlayers(
        rivalries.flatMap((entry) => [{ playerId: entry.aId }, { playerId: entry.bId }]),
        { viewer }
    );
    const byId = new Map(players.map((entry) => [entry.playerId, entry.player]));
    return rivalries.map((entry) => ({
        ...entry,
        a: byId.get(entry.aId) || null,
        b: byId.get(entry.bId) || null,
    }));
};

const withPickPlayers = async (breakdowns, viewer) => ({
    ...breakdowns,
    players: (await attachPlayers(breakdowns.players, { viewer }))
        .filter((row) => row.player)
        .sort((a, b) => a.player.displayName.localeCompare(b.player.displayName)),
});

const CARRIED_KEYS = new Set([
    'deck',
    'commander',
    'partner',
    'bracket',
    'colors',
    'hero',
    'faction',
    'leader',
]);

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

// Adds `previousRank`: the rank each player had before the most recent game night
// (games within 12 hours of the latest one), so the UI can show movement arrows.
const withRankChange = (games) => {
    const current = computeStandings(games);
    const latest = games.reduce((max, game) => Math.max(max, new Date(game.playedAt).getTime()), 0);
    const before = games.filter(
        (game) => new Date(game.playedAt).getTime() < latest - 12 * 60 * 60 * 1000
    );

    if (!before.length) {
        return current;
    }

    const previous = new Map(computeStandings(before).map((row) => [row.playerId, row.rank]));
    return current.map((row) => ({ ...row, previousRank: previous.get(row.playerId) ?? null }));
};

const validateDefinition = (gameType, format, shape, { creating = false } = {}) => {
    const game = getGame(gameType);
    const definition = getFormat(gameType, format);

    if (!game) {
        throw new HttpError(400, 'Unknown game type');
    }

    if (!definition || (creating && definition.legacy)) {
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
        const definition = validateDefinition(input.gameType, input.format, input.defaultShape, {
            creating: true,
        });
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
                pointsConfig: leaderboardPoints(
                    input.mode,
                    input.pointsConfig || definition.points
                ),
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

        const definition = validateDefinition(
            leaderboard.gameType,
            leaderboard.format,
            input.defaultShape || leaderboard.defaultShape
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
                pointsConfig: leaderboardPoints(
                    input.mode ?? leaderboard.mode,
                    input.pointsConfig || leaderboard.pointsConfig
                ),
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

// Admin-only. Removes the leaderboard with all of its games and tournaments
// (they cascade in the database); the audit log keeps the counts.
const deleteLeaderboard = async (req, id) =>
    sequelize.transaction(async (transaction) => {
        const leaderboard = await ScoreboardLeaderboard.findByPk(id, { transaction, lock: true });

        if (!leaderboard) {
            throw notFound('Leaderboard');
        }

        const [games, tournaments] = await Promise.all([
            ScoreboardGame.count({ where: { leaderboardId: id }, transaction }),
            ScoreboardTournament.count({ where: { leaderboardId: id }, transaction }),
        ]);

        await audit(req, transaction, {
            action: 'delete',
            entityType: 'leaderboard',
            entityId: leaderboard.id,
            placeId: leaderboard.placeId,
            summary: `${leaderboard.name} (${games} games, ${tournaments} tournaments)`,
            before: plain(leaderboard),
        });
        await leaderboard.destroy({ transaction });
        return { games, tournaments };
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
    const allGames = await gamesOn([leaderboard.id]);
    const games = allGames.filter((game) =>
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
    const gameFields = fieldsForFormat(game?.gameFields || [], leaderboard.format);
    const numericKeys = gameFields
        .filter((field) => field.type === 'number')
        .map((field) => field.key);
    const filterableKeys = gameFields.filter((field) => field.filterable).map((field) => field.key);
    const insights = computeLeaderboardInsights(games, { numericKeys });
    const fieldKeys = statFieldKeys([leaderboard]);
    const breakdowns = computeBreakdowns(games, fieldKeys);

    return {
        leaderboard: serializeLeaderboard(leaderboard),
        standings: await attachPlayers(withRankChange(games), { viewer }),
        stats: fieldStatsOf(breakdowns, games, fieldKeys),
        breakdowns: await withPickPlayers(breakdowns, viewer),
        filterOptions: computeFilterOptions(allGames, filterableKeys),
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
    const where = {
        placeId: place.id,
        mode: 'competitive',
        ...(isEditor(viewer) ? {} : { active: true }),
    };

    if (query.leaderboards.length > 0) {
        where.id = { [Op.in]: query.leaderboards };
    } else if (query.tag) {
        where.tags = { [Op.contains]: [query.tag] };
    }

    const leaderboards = await ScoreboardLeaderboard.findAll({ where, order: [['name', 'ASC']] });
    const games = await gamesOn(leaderboards.map((entry) => entry.id));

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

// Quick-entry helpers for the record sheet: the last few lineups on this leaderboard,
// players who played today, each player's most recent participant details, and how
// often each player plays here (to order the picker).
const getRecent = async (leaderboardId) => {
    const leaderboard = await ScoreboardLeaderboard.findByPk(leaderboardId);

    if (!leaderboard) {
        throw notFound('Leaderboard');
    }

    const games = await ScoreboardGame.findAll({
        where: { leaderboardId, status: 'completed' },
        attributes: ['id', 'shape', 'playedAt'],
        include: [
            {
                association: 'participants',
                attributes: ['playerId', 'team', 'meta'],
                include: [
                    {
                        association: 'player',
                        attributes: ['id', 'username', 'firstName', 'lastName'],
                    },
                ],
            },
        ],
        order: [
            ['playedAt', 'DESC'],
            ['id', 'DESC'],
        ],
        limit: 200,
    });

    const dayStart = new Date();
    dayStart.setHours(dayStart.getHours() - 12);
    const players = new Map();
    const counts = new Map();
    const lastMeta = {};
    const today = new Set();
    const lineups = [];
    const seenLineups = new Set();

    for (const game of games) {
        const ids = game.participants.map((entry) => entry.playerId).sort((a, b) => a - b);
        const key = ids.join(',');
        if (lineups.length < 3 && !seenLineups.has(key)) {
            seenLineups.add(key);
            lineups.push({ gameId: game.id, shape: game.shape, playerIds: ids });
        }
        for (const entry of game.participants) {
            players.set(entry.playerId, entry.player);
            counts.set(entry.playerId, (counts.get(entry.playerId) || 0) + 1);
            // Only what a player brings from game to game (deck, commander, hero,
            // colours, faction…); seats, awards like Longest Road and teams are per game.
            const carried = Object.fromEntries(
                Object.entries(entry.meta || {}).filter(([key]) => CARRIED_KEYS.has(key))
            );
            if (!lastMeta[entry.playerId] && Object.keys(carried).length) {
                lastMeta[entry.playerId] = carried;
            }
            if (game.playedAt >= dayStart) {
                today.add(entry.playerId);
            }
        }
    }

    const serialize = (id) => {
        const player = players.get(id);
        return player
            ? {
                  id: player.id,
                  username: player.username,
                  firstName: player.firstName,
                  lastName: player.lastName,
                  displayName: `${player.firstName} ${player.lastName}`.trim(),
              }
            : null;
    };

    return {
        lineups: lineups.map((lineup) => ({
            ...lineup,
            players: lineup.playerIds.map(serialize).filter(Boolean),
        })),
        today: [...today].map(serialize).filter(Boolean),
        frequent: [...counts.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 12)
            .map(([id]) => serialize(id))
            .filter(Boolean),
        lastMeta,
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
    const keys = [...gameKeys, ...participantKeys];
    if (!keys.length) {
        return {};
    }
    // One pass over each table: values per key, most used first, 200 per key at most.
    const rows = await sequelize.query(
        `SELECT key, value FROM (
             SELECT key, value, row_number() OVER (
                        PARTITION BY key ORDER BY count(*) DESC, value ASC) AS position
             FROM (
                 SELECT k AS key, g.meta->>k AS value
                 FROM "ScoreboardGames" g
                 JOIN "ScoreboardLeaderboards" l ON l.id = g."leaderboardId"
                 CROSS JOIN unnest(ARRAY[:gameKeys]::text[]) AS k
                 WHERE l."gameType" = :gameType AND g.meta->>k IS NOT NULL
                 UNION ALL
                 SELECT k, p.meta->>k
                 FROM "ScoreboardGameParticipants" p
                 JOIN "ScoreboardGames" g ON g.id = p."gameId"
                 JOIN "ScoreboardLeaderboards" l ON l.id = g."leaderboardId"
                 CROSS JOIN unnest(ARRAY[:participantKeys]::text[]) AS k
                 WHERE l."gameType" = :gameType AND p.meta->>k IS NOT NULL
             ) used
             GROUP BY key, value
         ) ranked
         WHERE position <= 200 AND value <> ''
         ORDER BY key, position`,
        {
            replacements: {
                gameType: leaderboard.gameType,
                // A never-matching key keeps the arrays non-empty.
                gameKeys: gameKeys.length ? gameKeys : [''],
                participantKeys: participantKeys.length ? participantKeys : [''],
            },
            type: sequelize.QueryTypes.SELECT,
        }
    );
    const result = Object.fromEntries(keys.map((key) => [key, []]));
    for (const row of rows) {
        result[row.key].push(row.value);
    }
    return result;
};

module.exports = {
    createLeaderboard,
    updateLeaderboard,
    deleteLeaderboard,
    findLeaderboard,
    getLeaderboard,
    listLeaderboardGames,
    getCombinedStandings,
    getSuggestions,
    getRecent,
    statFieldKeys,
};

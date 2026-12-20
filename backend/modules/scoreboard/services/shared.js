const { Op, literal } = require('sequelize');
const {
    ScoreboardAuditLog,
    ScoreboardGame,
    ScoreboardGameParticipant,
    ScoreboardLeaderboard,
    ScoreboardPlayer,
} = require('../../../models');
const { pointsFor } = require('../scoreboard.results');
const { shapesFor } = require('../games');
const { slugify } = require('../scoreboard.slug');
const { HttpError } = require('../scoreboard.errors');
const { leaderboardPoints } = require('../scoreboard.mode');

const playerAttributes = ['id', 'username', 'firstName', 'lastName', 'userId', 'createdById'];

// Scoreboard roles: `scoreboard` members record games and run their own tournaments;
// `scoreboard_admin` (and the site-wide `admin`) can change everything.
const MEMBER_ROLES = ['scoreboard', 'scoreboard_admin', 'admin'];
const ADMIN_ROLES = ['scoreboard_admin', 'admin'];

const isEditor = (user) => MEMBER_ROLES.includes(user?.role);
const isScoreboardAdmin = (user) => ADMIN_ROLES.includes(user?.role);

// Admins can change anything; members only what they created.
const canManage = (user, entity) =>
    isScoreboardAdmin(user) ||
    (isEditor(user) && Boolean(entity) && entity.createdById === user.id);

const assertCanManage = (user, entity, what = 'this') => {
    if (!canManage(user, entity)) {
        throw new HttpError(403, `Only an admin or the person who created ${what} can change it`);
    }
};

// A player with a login is someone's account, so only admins may edit it.
const assertCanEditPlayer = (user, player) => {
    if (player?.userId && !isScoreboardAdmin(user)) {
        throw new HttpError(403, 'Only an admin can change a player who has a login');
    }
    assertCanManage(user, player, 'this player');
};

const serializePlayer = (player, { viewer } = {}) => {
    if (!player) {
        return null;
    }

    const values = typeof player.get === 'function' ? player.get({ plain: true }) : player;
    const serialized = {
        id: values.id,
        username: values.username,
        firstName: values.firstName,
        lastName: values.lastName,
        displayName: `${values.firstName} ${values.lastName}`.trim(),
    };

    if (isEditor(viewer)) {
        serialized.hasAccount = Boolean(values.userId);
        serialized.createdById = values.createdById ?? null;

        if (values.user && isScoreboardAdmin(viewer)) {
            serialized.account = {
                email: values.user.email,
                role: values.user.role,
            };
        }
    }

    return serialized;
};

const serializeLeaderboard = (leaderboard) => {
    const values =
        typeof leaderboard.get === 'function' ? leaderboard.get({ plain: true }) : leaderboard;

    return {
        id: values.id,
        slug: values.slug,
        name: values.name,
        description: values.description,
        gameType: values.gameType,
        format: values.format,
        mode: values.mode || 'competitive',
        defaultShape: values.defaultShape,
        // The game shapes this leaderboard records (only generic board games pick per game).
        shapes: shapesFor(values),
        tags: values.tags || [],
        pointsConfig: leaderboardPoints(values.mode, values.pointsConfig),
        active: values.active,
    };
};

const serializeGame = (game, pointsConfig) => {
    const values = typeof game.get === 'function' ? game.get({ plain: true }) : game;
    const config =
        pointsConfig ||
        leaderboardPoints(values.leaderboard?.mode, values.leaderboard?.pointsConfig);
    const participants = [...(values.participants || [])].sort(
        (a, b) =>
            (a.team ?? 0) - (b.team ?? 0) ||
            (a.placement ?? 99) - (b.placement ?? 99) ||
            a.id - b.id
    );

    return {
        id: values.id,
        leaderboardId: values.leaderboardId,
        tournamentId: values.tournamentId,
        round: values.round,
        tableNumber: values.tableNumber,
        shape: values.shape,
        status: values.status,
        playedAt: values.playedAt,
        notes: values.notes,
        meta: values.meta || {},
        createdById: values.createdById ?? null,
        leaderboard: values.leaderboard
            ? {
                  id: values.leaderboard.id,
                  slug: values.leaderboard.slug,
                  name: values.leaderboard.name,
                  gameType: values.leaderboard.gameType,
                  format: values.leaderboard.format,
                  mode: values.leaderboard.mode || 'competitive',
                  // Enough to edit the game under its leaderboard's rules.
                  ...(values.leaderboard.defaultShape
                      ? {
                            defaultShape: values.leaderboard.defaultShape,
                            shapes: shapesFor(values.leaderboard),
                            pointsConfig: values.leaderboard.pointsConfig,
                        }
                      : {}),
              }
            : undefined,
        tournament: values.tournament
            ? { id: values.tournament.id, name: values.tournament.name }
            : undefined,
        participants: participants.map((participant) => ({
            playerId: participant.playerId,
            player: serializePlayer(participant.player),
            team: participant.team,
            placement: participant.placement,
            result: participant.result,
            score: participant.score,
            meta: participant.meta || {},
            points:
                values.status === 'completed' ? pointsFor(config, values.shape, participant) : null,
        })),
    };
};

const gameIncludes = ({ withLeaderboard = true } = {}) => [
    {
        model: ScoreboardGameParticipant,
        as: 'participants',
        include: [{ model: ScoreboardPlayer, as: 'player', attributes: playerAttributes }],
    },
    ...(withLeaderboard
        ? [
              {
                  model: ScoreboardLeaderboard,
                  as: 'leaderboard',
                  attributes: [
                      'id',
                      'slug',
                      'name',
                      'gameType',
                      'format',
                      'defaultShape',
                      'pointsConfig',
                      'mode',
                  ],
              },
              { association: 'tournament', attributes: ['id', 'name'] },
          ]
        : []),
];

const matchesFilter = (game, filterKey, filterValue) => {
    if (!filterKey || !filterValue) {
        return true;
    }

    const value = game.meta?.[filterKey];
    return typeof value === 'string' && value.toLowerCase() === filterValue.toLowerCase();
};

// Loads completed games as plain stat inputs with their leaderboard's points configuration.
// `participantWhere` (a player id) keeps only games that player took part in.
const loadStatGames = async (where, { participantWhere } = {}) => {
    const playerId = Number(participantWhere);
    const games = await ScoreboardGame.findAll({
        where: {
            ...where,
            status: 'completed',
            ...(participantWhere
                ? {
                      [Op.and]: [
                          ...(where?.[Op.and] || []),
                          literal(
                              `"ScoreboardGame"."id" IN (SELECT "gameId" FROM "ScoreboardGameParticipants" WHERE "playerId" = ${playerId})`
                          ),
                      ],
                  }
                : {}),
        },
        attributes: ['id', 'leaderboardId', 'tournamentId', 'shape', 'playedAt', 'meta'],
        include: [
            {
                model: ScoreboardGameParticipant,
                as: 'participants',
                attributes: ['playerId', 'team', 'placement', 'result', 'score', 'meta'],
            },
            {
                model: ScoreboardLeaderboard,
                as: 'leaderboard',
                attributes: ['id', 'gameType', 'format', 'pointsConfig', 'mode'],
            },
        ],
        order: [
            ['playedAt', 'ASC'],
            ['id', 'ASC'],
        ],
    });

    return games
        .map((game) => game.get({ plain: true }))
        .map((game) => ({
            ...game,
            mode: game.leaderboard.mode || 'competitive',
            pointsConfig: leaderboardPoints(game.leaderboard.mode, game.leaderboard.pointsConfig),
        }));
};

const attachPlayers = async (rows, { viewer } = {}) => {
    const ids = [...new Set(rows.map((row) => row.playerId))];
    const players = ids.length
        ? await ScoreboardPlayer.findAll({
              where: { id: { [Op.in]: ids } },
              attributes: playerAttributes,
          })
        : [];
    const byId = new Map(players.map((player) => [player.id, serializePlayer(player, { viewer })]));

    return rows.map((row) => ({ ...row, player: byId.get(row.playerId) || null }));
};

const audit = (
    req,
    transaction,
    { action, entityType, entityId, placeId, summary, before, after }
) =>
    ScoreboardAuditLog.create(
        {
            userId: req.user?.id ?? null,
            placeId: placeId ?? null,
            action,
            entityType,
            entityId: entityId ?? null,
            summary: summary ? String(summary).slice(0, 200) : null,
            before: before ?? null,
            after: after ?? null,
        },
        { transaction }
    );

const plain = (instance) => (instance ? instance.get({ plain: true }) : null);

const resolveSlug = async (Model, requested, name, scope = {}, excludeId = null) => {
    const base = requested || slugify(name);

    if (!base) {
        throw new HttpError(400, 'Choose a name that contains letters or numbers');
    }

    const taken = async (candidate) =>
        Model.count({
            where: {
                ...scope,
                slug: candidate,
                ...(excludeId ? { id: { [Op.ne]: excludeId } } : {}),
            },
        });

    if (requested) {
        if (await taken(base)) {
            throw new HttpError(409, 'That short link is already used');
        }
        return base;
    }

    for (let suffix = 1; suffix < 100; suffix += 1) {
        const candidate = suffix === 1 ? base : `${base.slice(0, 75)}-${suffix}`;
        if (!(await taken(candidate))) {
            return candidate;
        }
    }

    throw new HttpError(409, 'Unable to create a unique short link');
};

const isUniqueError = (error) => error?.name === 'SequelizeUniqueConstraintError';

module.exports = {
    playerAttributes,
    MEMBER_ROLES,
    ADMIN_ROLES,
    isEditor,
    isScoreboardAdmin,
    canManage,
    assertCanManage,
    assertCanEditPlayer,
    serializePlayer,
    serializeLeaderboard,
    serializeGame,
    gameIncludes,
    matchesFilter,
    loadStatGames,
    attachPlayers,
    audit,
    plain,
    resolveSlug,
    isUniqueError,
};

const { Op } = require('sequelize');
const {
    sequelize,
    ScoreboardGame,
    ScoreboardGameParticipant,
    ScoreboardLeaderboard,
    ScoreboardPlayer,
    ScoreboardTournament,
} = require('../../../models');
const { getGame, getFormat, parseMeta } = require('../games');
const { normalizeResults, validateLineup } = require('../scoreboard.results');
const { HttpError, notFound } = require('../scoreboard.errors');
const { serializeGame, gameIncludes, audit, canManage, isScoreboardAdmin } = require('./shared');

const loadGame = (id, options = {}) =>
    ScoreboardGame.findByPk(id, { include: gameIncludes(), ...options });

const getGameDetail = async (id) => {
    const game = await loadGame(id);

    if (!game) {
        throw notFound('Game');
    }

    return serializeGame(game);
};

// Validates and normalizes a game payload against its leaderboard and the game definition.
const prepareGame = async (leaderboard, input, transaction) => {
    const definition = getGame(leaderboard.gameType);
    const format = getFormat(leaderboard.gameType, leaderboard.format);

    if (!definition || !format) {
        throw new HttpError(400, 'This leaderboard uses a game that is no longer available');
    }

    if (!format.shapes.includes(input.shape)) {
        throw new HttpError(400, 'This leaderboard does not support that game type');
    }

    const completed = input.status === 'completed';
    const gameMeta = parseMeta(definition.gameFields, leaderboard.format, input.meta, {
        requireValues: completed,
    });
    const errors = [...gameMeta.errors];
    const participants = input.participants.map((participant) => {
        const parsed = parseMeta(
            definition.participantFields,
            leaderboard.format,
            participant.meta
        );
        errors.push(...parsed.errors);
        // Seat order is assigned by tournament pairing and kept through edits.
        const seat = Number(participant.meta?.seat);
        if (Number.isInteger(seat) && seat >= 1 && seat <= 16) {
            parsed.meta.seat = seat;
        }
        return {
            playerId: participant.playerId,
            team: participant.team ?? null,
            placement: participant.placement ?? null,
            result: participant.result ?? null,
            score: participant.score ?? null,
            meta: parsed.meta,
        };
    });

    if (errors.length > 0) {
        throw new HttpError(400, errors.join(', '));
    }

    const ids = participants.map((participant) => participant.playerId);
    const found = await ScoreboardPlayer.count({ where: { id: { [Op.in]: ids } }, transaction });

    if (found !== new Set(ids).size) {
        throw new HttpError(400, 'One or more players do not exist');
    }

    let normalized;

    if (completed) {
        normalized = normalizeResults(input.shape, participants, { outcome: input.outcome });
    } else {
        validateLineup(input.shape, participants);
        normalized = participants.map((participant) => ({
            ...participant,
            placement: null,
            result: null,
        }));
    }

    return { meta: gameMeta.meta, participants: normalized };
};

const assertTournament = async (tournamentId, leaderboardId, transaction) => {
    if (!tournamentId) {
        return null;
    }

    const tournament = await ScoreboardTournament.findByPk(tournamentId, { transaction });

    if (!tournament || tournament.leaderboardId !== leaderboardId) {
        throw new HttpError(400, 'The tournament does not belong to this leaderboard');
    }

    return tournament;
};

// Members can change games they recorded, and the tables of tournaments they run.
const assertGameAccess = async (user, game, transaction) => {
    if (canManage(user, game)) {
        return;
    }
    if (game.tournamentId) {
        const tournament = await ScoreboardTournament.findByPk(game.tournamentId, {
            attributes: ['id', 'createdById'],
            transaction,
        });
        if (canManage(user, tournament)) {
            return;
        }
    }
    throw new HttpError(403, 'Only an admin or the person who recorded this game can change it');
};

const auditSnapshot = (game, participants) => ({
    shape: game.shape,
    status: game.status,
    round: game.round,
    tableNumber: game.tableNumber,
    playedAt: game.playedAt,
    meta: game.meta,
    participants: participants.map(({ playerId, team, placement, result, score, meta }) => ({
        playerId,
        team,
        placement,
        result,
        score,
        meta,
    })),
});

const createGame = async (req, input) => {
    const id = await sequelize.transaction(async (transaction) => {
        const leaderboard = await ScoreboardLeaderboard.findByPk(input.leaderboardId, {
            transaction,
        });

        if (!leaderboard) {
            throw notFound('Leaderboard');
        }

        if (!leaderboard.active && !isScoreboardAdmin(req.user)) {
            throw new HttpError(403, 'This leaderboard is hidden');
        }

        const tournament = await assertTournament(input.tournamentId, leaderboard.id, transaction);
        if (tournament && !canManage(req.user, tournament)) {
            throw new HttpError(403, 'Only an admin or the tournament organiser can add tables');
        }
        const prepared = await prepareGame(leaderboard, input, transaction);
        const game = await ScoreboardGame.create(
            {
                leaderboardId: leaderboard.id,
                tournamentId: tournament?.id ?? null,
                round: input.round ?? (tournament ? tournament.currentRound || 1 : null),
                tableNumber: input.tableNumber ?? null,
                shape: input.shape,
                status: input.status,
                playedAt: input.playedAt || new Date(),
                notes: input.notes ?? null,
                meta: prepared.meta,
                createdById: req.user.id,
            },
            { transaction }
        );
        await ScoreboardGameParticipant.bulkCreate(
            prepared.participants.map((participant) => ({ ...participant, gameId: game.id })),
            { transaction }
        );
        await audit(req, transaction, {
            action: 'create',
            entityType: 'game',
            entityId: game.id,
            placeId: leaderboard.placeId,
            summary: `${leaderboard.name} · ${input.shape}`,
            after: auditSnapshot(game, prepared.participants),
        });
        return game.id;
    });

    return getGameDetail(id);
};

const updateGame = async (req, id, input) => {
    await sequelize.transaction(async (transaction) => {
        const game = await ScoreboardGame.findByPk(id, {
            include: [
                { model: ScoreboardGameParticipant, as: 'participants' },
                { model: ScoreboardLeaderboard, as: 'leaderboard' },
            ],
            transaction,
        });

        if (!game) {
            throw notFound('Game');
        }

        await assertGameAccess(req.user, game, transaction);
        const before = auditSnapshot(game, game.participants);
        const prepared = await prepareGame(game.leaderboard, input, transaction);

        await game.update(
            {
                shape: input.shape,
                status: input.status,
                round: input.round === undefined ? game.round : input.round,
                tableNumber: input.tableNumber === undefined ? game.tableNumber : input.tableNumber,
                playedAt: input.playedAt || game.playedAt,
                notes: input.notes === undefined ? game.notes : input.notes,
                meta: prepared.meta,
            },
            { transaction }
        );
        await ScoreboardGameParticipant.destroy({ where: { gameId: game.id }, transaction });
        await ScoreboardGameParticipant.bulkCreate(
            prepared.participants.map((participant) => ({ ...participant, gameId: game.id })),
            { transaction }
        );
        await audit(req, transaction, {
            action: 'update',
            entityType: 'game',
            entityId: game.id,
            placeId: game.leaderboard.placeId,
            summary: `${game.leaderboard.name} · ${input.shape}`,
            before,
            after: auditSnapshot(game, prepared.participants),
        });
    });

    return getGameDetail(id);
};

const deleteGame = async (req, id) =>
    sequelize.transaction(async (transaction) => {
        const game = await ScoreboardGame.findByPk(id, {
            include: [
                { model: ScoreboardGameParticipant, as: 'participants' },
                { model: ScoreboardLeaderboard, as: 'leaderboard' },
            ],
            transaction,
        });

        if (!game) {
            throw notFound('Game');
        }

        await assertGameAccess(req.user, game, transaction);
        await audit(req, transaction, {
            action: 'delete',
            entityType: 'game',
            entityId: game.id,
            placeId: game.leaderboard.placeId,
            summary: `${game.leaderboard.name} · ${game.shape}`,
            before: auditSnapshot(game, game.participants),
        });
        await game.destroy({ transaction });
    });

module.exports = { getGameDetail, createGame, updateGame, deleteGame, loadGame };

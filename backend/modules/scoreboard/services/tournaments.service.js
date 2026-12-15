const { Op } = require('sequelize');
const {
    sequelize,
    ScoreboardTournament,
    ScoreboardTournamentPlayer,
    ScoreboardLeaderboard,
    ScoreboardPlayer,
    ScoreboardGame,
} = require('../../../models');
const { getGame } = require('../games');
const { computeStandings } = require('../scoreboard.stats');
const { HttpError, notFound } = require('../scoreboard.errors');
const {
    playerAttributes,
    isEditor,
    serializePlayer,
    serializeLeaderboard,
    serializeGame,
    gameIncludes,
    attachPlayers,
    audit,
    plain,
} = require('./shared');

const serializeTournament = (tournament) => ({
    id: tournament.id,
    leaderboardId: tournament.leaderboardId,
    name: tournament.name,
    kind: tournament.kind,
    status: tournament.status,
    currentRound: tournament.currentRound,
    roundEndsAt: tournament.roundEndsAt,
    startsAt: tournament.startsAt,
    finishedAt: tournament.finishedAt,
    notes: tournament.notes,
});

const assertKind = (gameType, kind) => {
    const game = getGame(gameType);

    if (!game?.tournamentKinds.some((entry) => entry.id === kind)) {
        throw new HttpError(400, 'Unknown tournament type for this game');
    }
};

const getTournament = async (id, viewer) => {
    const tournament = await ScoreboardTournament.findByPk(id, {
        include: [
            {
                model: ScoreboardLeaderboard,
                as: 'leaderboard',
            },
            {
                model: ScoreboardTournamentPlayer,
                as: 'entries',
                include: [{ model: ScoreboardPlayer, as: 'player', attributes: playerAttributes }],
            },
        ],
    });

    if (
        !tournament ||
        (!isEditor(viewer) && (tournament.status === 'draft' || !tournament.leaderboard.active))
    ) {
        throw notFound('Tournament');
    }

    const games = await ScoreboardGame.findAll({
        where: { tournamentId: tournament.id },
        include: gameIncludes({ withLeaderboard: false }),
        order: [
            ['round', 'ASC'],
            ['tableNumber', 'ASC'],
            ['id', 'ASC'],
        ],
    });
    const pointsConfig = tournament.leaderboard.pointsConfig;
    const statGames = games
        .filter((game) => game.status === 'completed')
        .map((game) => ({ ...game.get({ plain: true }), pointsConfig }));
    const standings = computeStandings(statGames);
    const entrants = tournament.entries.map((entry) => entry.playerId);
    const ranked = new Set(standings.map((row) => row.playerId));

    for (const playerId of entrants) {
        if (!ranked.has(playerId)) {
            standings.push({
                playerId,
                games: 0,
                wins: 0,
                draws: 0,
                losses: 0,
                points: 0,
                winRate: 0,
                form: [],
                rank: null,
            });
        }
    }

    const dropped = new Set(
        tournament.entries.filter((entry) => entry.dropped).map((entry) => entry.playerId)
    );
    const rounds = new Map();

    for (const game of games) {
        const round = game.round || 1;
        const list = rounds.get(round) || [];
        list.push(serializeGame(game, pointsConfig));
        rounds.set(round, list);
    }

    return {
        tournament: serializeTournament(tournament),
        leaderboard: serializeLeaderboard(tournament.leaderboard),
        entrants: tournament.entries
            .map((entry) => ({
                ...serializePlayer(entry.player, { viewer }),
                dropped: entry.dropped,
            }))
            .sort((a, b) => a.displayName.localeCompare(b.displayName)),
        standings: (await attachPlayers(standings, { viewer })).map((row) => ({
            ...row,
            dropped: dropped.has(row.playerId),
        })),
        rounds: [...rounds.entries()]
            .sort(([a], [b]) => a - b)
            .map(([round, roundGames]) => ({ round, games: roundGames })),
        serverTime: new Date().toISOString(),
    };
};

const createTournament = async (req, input) => {
    const id = await sequelize.transaction(async (transaction) => {
        const leaderboard = await ScoreboardLeaderboard.findByPk(input.leaderboardId, {
            transaction,
        });

        if (!leaderboard) {
            throw notFound('Leaderboard');
        }

        assertKind(leaderboard.gameType, input.kind);
        const playerIds = [...new Set(input.playerIds)];

        if (playerIds.length) {
            const found = await ScoreboardPlayer.count({
                where: { id: { [Op.in]: playerIds } },
                transaction,
            });
            if (found !== playerIds.length) {
                throw new HttpError(400, 'One or more players do not exist');
            }
        }

        const tournament = await ScoreboardTournament.create(
            {
                leaderboardId: leaderboard.id,
                name: input.name,
                kind: input.kind,
                notes: input.notes ?? null,
                startsAt: input.startsAt || new Date(),
                createdById: req.user.id,
            },
            { transaction }
        );
        await ScoreboardTournamentPlayer.bulkCreate(
            playerIds.map((playerId) => ({ tournamentId: tournament.id, playerId })),
            { transaction }
        );
        await audit(req, transaction, {
            action: 'create',
            entityType: 'tournament',
            entityId: tournament.id,
            placeId: leaderboard.placeId,
            summary: tournament.name,
            after: { ...plain(tournament), playerIds },
        });
        return tournament.id;
    });

    return getTournament(id, req.user);
};

const updateTournament = async (req, id, input) => {
    await sequelize.transaction(async (transaction) => {
        const tournament = await ScoreboardTournament.findByPk(id, {
            include: [{ model: ScoreboardLeaderboard, as: 'leaderboard' }],
            transaction,
            lock: { level: transaction.LOCK.UPDATE, of: ScoreboardTournament },
        });

        if (!tournament) {
            throw notFound('Tournament');
        }

        if (input.kind) {
            assertKind(tournament.leaderboard.gameType, input.kind);
        }

        const before = plain(tournament);
        delete before.leaderboard;
        const changes = { ...input };
        delete changes.roundMinutes;

        if (
            input.status === 'live' &&
            tournament.status !== 'live' &&
            tournament.currentRound === 0
        ) {
            changes.currentRound = input.currentRound || 1;
        }

        if (input.status === 'finished' && tournament.status !== 'finished') {
            changes.finishedAt = new Date();
            changes.roundEndsAt = null;
        }

        if (input.status && input.status !== 'finished') {
            changes.finishedAt = null;
        }

        if (input.roundMinutes !== undefined) {
            changes.roundEndsAt =
                input.roundMinutes > 0 ? new Date(Date.now() + input.roundMinutes * 60_000) : null;
        } else if (
            input.currentRound !== undefined &&
            input.currentRound !== tournament.currentRound
        ) {
            changes.roundEndsAt = null;
        }

        await tournament.update(changes, { transaction });
        const after = plain(tournament);
        delete after.leaderboard;
        await audit(req, transaction, {
            action: 'update',
            entityType: 'tournament',
            entityId: tournament.id,
            placeId: tournament.leaderboard.placeId,
            summary: tournament.name,
            before,
            after,
        });
    });

    return getTournament(id, req.user);
};

const updateEntries = async (req, id, input) => {
    await sequelize.transaction(async (transaction) => {
        const tournament = await ScoreboardTournament.findByPk(id, {
            include: [{ model: ScoreboardLeaderboard, as: 'leaderboard' }],
            transaction,
        });

        if (!tournament) {
            throw notFound('Tournament');
        }

        if (input.add.length) {
            const found = await ScoreboardPlayer.count({
                where: { id: { [Op.in]: input.add } },
                transaction,
            });
            if (found !== new Set(input.add).size) {
                throw new HttpError(400, 'One or more players do not exist');
            }

            await ScoreboardTournamentPlayer.bulkCreate(
                [...new Set(input.add)].map((playerId) => ({ tournamentId: id, playerId })),
                { transaction, ignoreDuplicates: true }
            );
        }

        if (input.remove.length) {
            const played = await ScoreboardGame.count({
                where: { tournamentId: id },
                include: [
                    {
                        association: 'participants',
                        where: { playerId: { [Op.in]: input.remove } },
                        required: true,
                    },
                ],
                transaction,
            });

            if (played > 0) {
                throw new HttpError(
                    409,
                    'Players with recorded games cannot be removed. Mark them as dropped instead.'
                );
            }

            await ScoreboardTournamentPlayer.destroy({
                where: { tournamentId: id, playerId: { [Op.in]: input.remove } },
                transaction,
            });
        }

        if (input.drop.length) {
            await ScoreboardTournamentPlayer.update(
                { dropped: true },
                { where: { tournamentId: id, playerId: { [Op.in]: input.drop } }, transaction }
            );
        }

        if (input.undrop.length) {
            await ScoreboardTournamentPlayer.update(
                { dropped: false },
                { where: { tournamentId: id, playerId: { [Op.in]: input.undrop } }, transaction }
            );
        }

        await audit(req, transaction, {
            action: 'update',
            entityType: 'tournament-entries',
            entityId: id,
            placeId: tournament.leaderboard.placeId,
            summary: tournament.name,
            after: input,
        });
    });

    return getTournament(id, req.user);
};

const deleteTournament = async (req, id) =>
    sequelize.transaction(async (transaction) => {
        const tournament = await ScoreboardTournament.findByPk(id, {
            include: [{ model: ScoreboardLeaderboard, as: 'leaderboard' }],
            transaction,
        });

        if (!tournament) {
            throw notFound('Tournament');
        }

        const games = await ScoreboardGame.count({ where: { tournamentId: id }, transaction });

        if (games > 0) {
            throw new HttpError(409, 'Delete the tournament games first');
        }

        const before = plain(tournament);
        delete before.leaderboard;
        await audit(req, transaction, {
            action: 'delete',
            entityType: 'tournament',
            entityId: id,
            placeId: tournament.leaderboard.placeId,
            summary: tournament.name,
            before,
        });
        await tournament.destroy({ transaction });
    });

module.exports = {
    getTournament,
    createTournament,
    updateTournament,
    updateEntries,
    deleteTournament,
};

const { Op } = require('sequelize');
const {
    sequelize,
    ScoreboardGame,
    ScoreboardGameParticipant,
    ScoreboardLeaderboard,
    ScoreboardPlayer,
    ScoreboardTournament,
    ScoreboardDeck,
} = require('../../../models');
const { getGame, getFormat, parseMeta, exclusiveErrors, shapesFor } = require('../games');
const { normalizeResults, placeByScore, validateLineup } = require('../scoreboard.results');
const { bestOfFor, resolveMatch } = require('../scoreboard.match');
const { HttpError, notFound } = require('../scoreboard.errors');
const { assertReport, reportPayload } = require('../scoreboard.report');
const { serializeGame, gameIncludes, audit, canManage, isScoreboardAdmin } = require('./shared');
const { newBadgesForGame } = require('./badges.service');
const { assertDeckSelection } = require('../scoreboard.decks');
const { notifyTournament, roundTables } = require('./push.service');
const { confirmMessages } = require('../scoreboard.notify');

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
const prepareGame = async (
    leaderboard,
    input,
    transaction,
    { tournament = null, previousShape, previousParticipants = [] } = {}
) => {
    const inTournament = Boolean(tournament);
    const definition = getGame(leaderboard.gameType);
    const format = getFormat(leaderboard.gameType, leaderboard.format);

    if (!definition || !format) {
        throw new HttpError(400, 'This leaderboard uses a game that is no longer available');
    }

    // Casual games follow the leaderboard's own rules; tournament tables may be paired
    // differently (a Swiss Commander event plays 1v1).
    // An older game keeps its own shape when edited.
    const allowed = inTournament
        ? format.shapes
        : [...new Set([...shapesFor(leaderboard), previousShape].filter(Boolean))];
    if (!allowed.includes(input.shape)) {
        throw new HttpError(400, 'This leaderboard does not support that game type');
    }

    const completed = input.status === 'completed';
    const gameMeta = parseMeta(definition.gameFields, leaderboard.format, input.meta, {
        requireValues: completed,
    });
    const errors = [...gameMeta.errors];
    const participantFields = definition.participantFields.filter(
        (field) => !field.shapes || field.shapes.includes(input.shape)
    );
    const participants = input.participants.map((participant) => {
        const parsed = parseMeta(participantFields, leaderboard.format, participant.meta, {
            context: gameMeta.meta,
        });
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

    // Validate ownership and format, retaining the submitted historical snapshot.
    const deckIds = input.participants.map((entry) => entry.meta?.savedDeckId ?? null);
    if (deckIds.some((deckId) => deckId !== null && (!Number.isInteger(deckId) || deckId <= 0)))
        throw new HttpError(400, 'Invalid saved deck');
    const wanted = [...new Set(deckIds.filter((deckId) => deckId !== null))];
    if (wanted.length) {
        const decks = new Map(
            (await ScoreboardDeck.findAll({ where: { id: wanted }, transaction })).map((deck) => [
                deck.id,
                deck,
            ])
        );
        for (const [index, participant] of participants.entries()) {
            const savedDeckId = deckIds[index];
            if (savedDeckId === null) continue;
            assertDeckSelection(
                decks.get(savedDeckId),
                participant,
                leaderboard,
                previousParticipants
            );
            participant.meta.savedDeckId = savedDeckId;
        }
    }

    errors.push(
        ...exclusiveErrors(
            participantFields,
            leaderboard.format,
            participants.map((participant) => participant.meta)
        )
    );

    if (errors.length > 0) {
        throw new HttpError(400, errors.join(', '));
    }

    const ids = participants.map((participant) => participant.playerId);
    const found = await ScoreboardPlayer.count({ where: { id: { [Op.in]: ids } }, transaction });

    if (found !== new Set(ids).size) {
        throw new HttpError(400, 'One or more players do not exist');
    }

    // Best-of matches (Magic 1v1): the winner of each game decides the match score.
    const bestOf = bestOfFor({ format, leaderboard, tournament, shape: input.shape });
    const meta = { ...gameMeta.meta };
    delete meta.games;
    delete meta.ended;
    if (completed && bestOf > 1 && Array.isArray(input.meta?.games)) {
        const match = resolveMatch(input.meta.games, bestOf, { ended: input.meta.ended === true });
        meta.games = input.meta.games;
        meta.bestOf = bestOf;
        if (!match.finished) {
            meta.ended = true;
        }
        // 'a' and 'b' in `games` are these players, whatever order they are stored in.
        meta.sides = participants.map((participant) => participant.playerId);
        participants.forEach((participant, index) => {
            participant.score = match.scores[index];
            participant.result = match.results[index];
            participant.placement = null;
        });
    } else if (input.shape === '1v1' && !format.scored && bestOf === 1 && !format.bestOf) {
        // Single-game 1v1 (Flesh and Blood): no score, just the result.
        participants.forEach((participant) => {
            participant.score = null;
        });
    }

    let normalized;

    if (completed) {
        normalized = normalizeResults(
            input.shape,
            format.scored ? placeByScore(input.shape, participants, format.scored) : participants,
            { outcome: input.outcome, format }
        );
        // Elimination bracket matches can't end in a draw: someone has to advance.
        if (
            tournament?.meta?.pairings?.[input.round ?? tournament.currentRound]?.phase ===
                'elim' &&
            !normalized.some((participant) => participant.result === 'win')
        ) {
            throw new HttpError(400, 'An elimination match needs a winner');
        }
    } else {
        validateLineup(input.shape, participants, format);
        normalized = participants.map((participant) => ({
            ...participant,
            placement: null,
            result: null,
        }));
    }

    return { meta, participants: normalized };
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
        const prepared = await prepareGame(leaderboard, input, transaction, { tournament });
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

    return withNewBadges(await getGameDetail(id), req.user);
};

// A completed game comes back with the badges each player earned with it.
const withNewBadges = async (game, viewer) => {
    if (game.status !== 'completed') {
        return game;
    }
    try {
        return { ...game, newBadges: await newBadgesForGame(game.id, viewer) };
    } catch {
        return game;
    }
};

const updateGame = async (req, id, input) => {
    let wasCompleted = false;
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
        wasCompleted = game.status === 'completed';
        await writeGame(req, game, input, transaction);
    });

    // Badges are announced once, when the result goes in.
    const saved = await getGameDetail(id);
    return wasCompleted ? saved : withNewBadges(saved, req.user);
};

// Saves a result over a loaded game (with participants and leaderboard). Any player
// report waiting on the table is cleared, as `meta` is rebuilt from the input.
const writeGame = async (req, game, input, transaction, { action = 'update', extraMeta } = {}) => {
    const before = auditSnapshot(game, game.participants);
    const tournament = game.tournamentId
        ? await ScoreboardTournament.findByPk(game.tournamentId, { transaction })
        : null;
    const prepared = await prepareGame(game.leaderboard, input, transaction, {
        tournament,
        previousShape: game.shape,
        previousParticipants: action === 'confirm' ? input.participants : game.participants,
    });
    if (extraMeta) {
        Object.assign(prepared.meta, extraMeta);
    }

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
        action,
        entityType: 'game',
        entityId: game.id,
        placeId: game.leaderboard.placeId,
        summary: `${game.leaderboard.name} · ${input.shape}`,
        before,
        after: auditSnapshot(game, prepared.participants),
    });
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

// Loads a tournament table with what deciding who may report it needs.
const loadReportContext = async (req, id, transaction) => {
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
    const tournament = game.tournamentId
        ? await ScoreboardTournament.findByPk(game.tournamentId, { transaction })
        : null;
    const player = await ScoreboardPlayer.findOne({
        where: { userId: req.user.id },
        attributes: ['id'],
        transaction,
    });
    return {
        game,
        tournament,
        playerId: player?.id ?? null,
        organiser: canManage(req.user, game) || canManage(req.user, tournament),
    };
};

const reportSummary = (game) =>
    `${game.leaderboard.name} · ${game.tournamentId ? `R${game.round} T${game.tableNumber}` : game.shape}`;

// A player at the table (or the organiser) reports the result; the table stays pending.
const reportResult = async (req, id, input) => {
    let reported = null;
    await sequelize.transaction(async (transaction) => {
        const context = await loadReportContext(req, id, transaction);
        const { game, playerId } = context;
        assertReport('report', context);
        const payload = reportPayload(game, input);
        // Validated like a saved result, without saving it. `result` is how it would be
        // stored, so the table can show it before it is confirmed.
        const prepared = await prepareGame(game.leaderboard, payload, transaction, {
            tournament: context.tournament,
            previousShape: game.shape,
        });
        const report = {
            payload,
            result: prepared.participants.map(({ playerId, team, placement, result, score }) => ({
                playerId,
                team,
                placement,
                result,
                score,
            })),
            ...(prepared.meta.games ? { games: prepared.meta.games } : {}),
            reportedBy: playerId,
            reportedByUser: req.user.id,
            at: new Date().toISOString(),
        };
        await game.update({ meta: { ...(game.meta || {}), report } }, { transaction });
        await audit(req, transaction, {
            action: 'report',
            entityType: 'game',
            entityId: game.id,
            placeId: game.leaderboard.placeId,
            summary: reportSummary(game),
            after: { report },
        });
        reported = { tournamentId: game.tournamentId, gameId: game.id, playerId };
    });
    // The other players at the table are asked to confirm.
    if (reported?.tournamentId) {
        notifyTournament(reported.tournamentId, async (tournament, entries) => {
            const table = (await roundTables(tournament)).find(
                (entry) => entry.id === reported.gameId
            );
            return table ? confirmMessages(tournament, entries, table, reported.playerId) : [];
        });
    }
    return getGameDetail(id);
};

// Another player at the table (or the organiser) accepts the report: it is saved as the
// table's result, exactly like the organiser entering it.
const confirmReport = async (req, id) => {
    await sequelize.transaction(async (transaction) => {
        const context = await loadReportContext(req, id, transaction);
        const { game, playerId } = context;
        assertReport('confirm', context);
        const { report } = game.meta;
        await writeGame(req, game, report.payload, transaction, {
            action: 'confirm',
            extraMeta: {
                reportedBy: report.reportedBy,
                confirmedBy: playerId,
                confirmedByUser: req.user.id,
            },
        });
    });
    return getGameDetail(id);
};

const disputeReport = async (req, id, input) => {
    await sequelize.transaction(async (transaction) => {
        const context = await loadReportContext(req, id, transaction);
        const { game, playerId } = context;
        assertReport('dispute', context);
        const disputed = {
            by: playerId,
            byUser: req.user.id,
            at: new Date().toISOString(),
            ...(input.note ? { note: input.note } : {}),
        };
        await game.update(
            { meta: { ...game.meta, report: { ...game.meta.report, disputed } } },
            { transaction }
        );
        await audit(req, transaction, {
            action: 'dispute',
            entityType: 'game',
            entityId: game.id,
            placeId: game.leaderboard.placeId,
            summary: reportSummary(game),
            after: { disputed },
        });
    });
    return getGameDetail(id);
};

module.exports = {
    getGameDetail,
    createGame,
    updateGame,
    deleteGame,
    loadGame,
    reportResult,
    confirmReport,
    disputeReport,
};

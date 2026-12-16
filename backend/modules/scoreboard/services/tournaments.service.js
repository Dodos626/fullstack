const { Op } = require('sequelize');
const {
    sequelize,
    ScoreboardTournament,
    ScoreboardTournamentPlayer,
    ScoreboardLeaderboard,
    ScoreboardPlayer,
    ScoreboardGame,
    ScoreboardGameParticipant,
} = require('../../../models');
const { getGame } = require('../games');
const {
    SCORING,
    computeTournamentStandings,
    buildRecords,
    withTiebreakers,
    pairSwiss,
    pairPods,
    cutPairings,
    podCutTables,
    cutWinners,
    recommendedRounds,
    recommendedCut,
    recommendedPodRounds,
    recommendedPodCut,
} = require('../scoreboard.tournament');
const { HttpError, notFound } = require('../scoreboard.errors');
const {
    playerAttributes,
    isEditor,
    isScoreboardAdmin,
    assertCanManage,
    serializePlayer,
    serializeLeaderboard,
    serializeGame,
    gameIncludes,
    attachPlayers,
    audit,
    plain,
} = require('./shared');

// Tournament configuration lives in `meta`:
//   structure: 'swiss' | 'pods' | 'manual'
//   scoring:   'mtr' | 'fab' | 'cedh' | 'placement'
//   rounds:    planned Swiss rounds; cut: top-cut size (0 = none)
//   roundMinutes: default round timer
//   pairings:  { [round]: { tables: [[playerId…]], byes: [playerId], phase: 'swiss'|'cut' } }
//   phase:     'swiss' | 'cut' | 'done'
const configOf = (tournament, leaderboard) => {
    const meta = tournament.meta || {};
    const kind = getGame(leaderboard.gameType)?.tournamentKinds.find(
        (entry) => entry.id === tournament.kind
    );
    const structure = meta.structure || kind?.structure || 'manual';
    return {
        structure,
        scoring:
            meta.scoring ||
            kind?.scoring ||
            (structure === 'pods' ? 'cedh' : leaderboard.gameType === 'fab' ? 'fab' : 'mtr'),
        rounds: meta.rounds ?? null,
        cut: meta.cut ?? null,
        roundMinutes: meta.roundMinutes ?? kind?.roundMinutes ?? null,
        seed: meta.seed ?? tournament.id,
        pairings: meta.pairings || {},
        phase: meta.phase || 'swiss',
    };
};

const byesOf = (config) =>
    Object.fromEntries(
        Object.entries(config.pairings)
            .filter(([, round]) => round.byes?.length)
            .map(([round, entry]) => [round, entry.byes])
    );

const recommend = (structure, players) =>
    structure === 'pods'
        ? { rounds: recommendedPodRounds(players), cut: recommendedPodCut(players) }
        : { rounds: recommendedRounds(players), cut: recommendedCut(players) };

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
    createdById: tournament.createdById ?? null,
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
    const config = configOf(tournament, tournament.leaderboard);
    const pointsConfig =
        config.structure === 'manual'
            ? tournament.leaderboard.pointsConfig
            : { ...SCORING[config.scoring], participation: 0 };
    const swissGames = games
        .filter((game) => game.status === 'completed')
        .map((game) => game.get({ plain: true }))
        .filter((game) => (config.pairings[game.round]?.phase || 'swiss') !== 'cut');
    const entrantList = tournament.entries.map((entry) => ({
        playerId: entry.playerId,
        dropped: entry.dropped,
    }));
    const standings = computeTournamentStandings(
        entrantList,
        swissGames.map((game) => ({
            ...game,
            participants: game.participants.map((participant) => ({
                ...participant,
                seat: participant.meta?.seat,
            })),
        })),
        { scoring: config.scoring, byes: byesOf(config) }
    ).map((row) => ({
        playerId: row.playerId,
        rank: row.rank,
        points: row.points,
        wins: row.wins,
        draws: row.draws,
        losses: row.losses,
        games: row.matches,
        byes: row.byes,
        winRate: row.matches ? Math.round((row.wins / row.matches) * 1000) / 10 : 0,
        tiebreakers: {
            omwp: row.omwp,
            gwp: row.gwp,
            ogwp: row.ogwp,
            mwp: row.mwp,
            cmp: row.cmp,
            mlp: row.mlp,
            omlp: row.omlp,
        },
        form: Object.keys(row.roundResults)
            .sort((a, b) => a - b)
            .map(
                (round) => ({ win: 'W', loss: 'L', draw: 'D', bye: 'W' })[row.roundResults[round]]
            ),
    }));
    const activeCount = entrantList.filter((entry) => !entry.dropped).length;

    const dropped = new Set(
        tournament.entries.filter((entry) => entry.dropped).map((entry) => entry.playerId)
    );
    const rounds = new Map();

    for (const game of games) {
        const round = game.round || 1;
        const list = rounds.get(round) || [];
        list.push(serializeGame(game, pointsConfig));
        // Show the seat order on pod tables.
        list.at(-1).participants.sort(
            (a, b) =>
                (a.meta?.seat ?? 99) - (b.meta?.seat ?? 99) ||
                (a.placement ?? 99) - (b.placement ?? 99)
        );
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
        structure: {
            ...config,
            seed: undefined,
            recommended: recommend(config.structure, activeCount),
            byes: config.pairings[tournament.currentRound]?.byes || [],
            currentPhase: config.pairings[tournament.currentRound]?.phase || null,
            paired: Boolean(config.pairings[tournament.currentRound]),
        },
        rounds: [...rounds.entries()]
            .sort(([a], [b]) => a - b)
            .map(([round, roundGames]) => ({
                round,
                phase: config.pairings[round]?.phase || 'swiss',
                byes: config.pairings[round]?.byes || [],
                games: roundGames,
            })),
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

        if (!leaderboard.active && !isScoreboardAdmin(req.user)) {
            throw new HttpError(403, 'This leaderboard is hidden');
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

        const kind = getGame(leaderboard.gameType).tournamentKinds.find(
            (entry) => entry.id === input.kind
        );
        const structure = input.structure || kind?.structure || 'manual';
        const tournament = await ScoreboardTournament.create(
            {
                leaderboardId: leaderboard.id,
                name: input.name,
                kind: input.kind,
                notes: input.notes ?? null,
                startsAt: input.startsAt || new Date(),
                meta: {
                    structure,
                    scoring: input.scoring || kind?.scoring,
                    rounds: input.rounds ?? null,
                    cut: input.cut ?? null,
                    roundMinutes: input.roundMinutes ?? kind?.roundMinutes ?? null,
                    pairings: {},
                    phase: 'swiss',
                },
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

        assertCanManage(req.user, tournament, 'this tournament');

        if (input.kind) {
            assertKind(tournament.leaderboard.gameType, input.kind);
        }

        const before = plain(tournament);
        delete before.leaderboard;
        const changes = { ...input };
        delete changes.roundMinutes;
        for (const key of ['structure', 'scoring', 'rounds', 'cut', 'defaultRoundMinutes']) {
            delete changes[key];
        }
        if (
            ['structure', 'scoring', 'rounds', 'cut', 'defaultRoundMinutes'].some(
                (key) => input[key] !== undefined
            )
        ) {
            const meta = { ...(tournament.meta || {}) };
            if (input.structure !== undefined) {
                if (Object.keys(meta.pairings || {}).length && input.structure !== meta.structure) {
                    throw new HttpError(409, 'The structure cannot change after rounds are paired');
                }
                meta.structure = input.structure;
            }
            if (input.scoring !== undefined) meta.scoring = input.scoring;
            if (input.rounds !== undefined) meta.rounds = input.rounds;
            if (input.cut !== undefined) meta.cut = input.cut;
            if (input.defaultRoundMinutes !== undefined) {
                meta.roundMinutes = input.defaultRoundMinutes;
            }
            changes.meta = meta;
        }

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

        assertCanManage(req.user, tournament, 'this tournament');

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

        assertCanManage(req.user, tournament, 'this tournament');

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

const loadForPairing = async (id, transaction) => {
    const tournament = await ScoreboardTournament.findByPk(id, {
        include: [
            { model: ScoreboardLeaderboard, as: 'leaderboard' },
            { model: ScoreboardTournamentPlayer, as: 'entries' },
        ],
        transaction,
        lock: { level: transaction.LOCK.UPDATE, of: ScoreboardTournament },
    });

    if (!tournament) {
        throw notFound('Tournament');
    }

    const games = await ScoreboardGame.findAll({
        where: { tournamentId: id },
        include: [{ model: ScoreboardGameParticipant, as: 'participants' }],
        transaction,
    });

    return { tournament, games: games.map((game) => game.get({ plain: true })) };
};

const createTables = async (req, tournament, round, tables, shape, transaction) => {
    for (const [index, players] of tables.entries()) {
        const game = await ScoreboardGame.create(
            {
                leaderboardId: tournament.leaderboardId,
                tournamentId: tournament.id,
                round,
                tableNumber: index + 1,
                shape,
                status: 'pending',
                playedAt: new Date(),
                meta: {},
                createdById: req.user.id,
            },
            { transaction }
        );
        await ScoreboardGameParticipant.bulkCreate(
            players.map((playerId, seat) => ({
                gameId: game.id,
                playerId,
                meta: shape === '1v1' ? {} : { seat: seat + 1 },
            })),
            { transaction }
        );
    }
};

// Pairs the next round (or the first one) according to the tournament structure and
// creates its tables as pending games. Swiss rounds come first; once the planned number
// of rounds is complete the top cut starts if one is configured.
const pairNextRound = async (req, id) => {
    await sequelize.transaction(async (transaction) => {
        const { tournament, games } = await loadForPairing(id, transaction);
        assertCanManage(req.user, tournament, 'this tournament');
        const config = configOf(tournament, tournament.leaderboard);

        if (config.structure === 'manual') {
            throw new HttpError(400, 'This tournament is paired by hand');
        }

        if (tournament.status === 'finished') {
            throw new HttpError(409, 'The tournament is finished');
        }

        const current = tournament.currentRound;
        const currentGames = games.filter((game) => game.round === current);

        if (current > 0 && currentGames.some((game) => game.status !== 'completed')) {
            throw new HttpError(409, 'Finish every table of this round first');
        }

        const active = tournament.entries.filter((entry) => !entry.dropped);
        const shape = config.structure === 'pods' ? 'ffa' : '1v1';
        const minimum = config.structure === 'pods' ? 3 : 2;

        if (active.length < minimum) {
            throw new HttpError(400, `At least ${minimum} active players are needed`);
        }

        const plan = { ...recommend(config.structure, active.length) };
        const plannedRounds = config.rounds || plan.rounds;
        const plannedCut = config.cut ?? plan.cut;
        const swissRoundsPlayed = Object.values(config.pairings).filter(
            (entry) => entry.phase !== 'cut'
        ).length;
        const round = current + 1;
        const pairings = { ...config.pairings };
        let phase = config.phase;
        let tables;
        let byes = [];

        const swissGames = games.filter(
            (game) => game.status === 'completed' && config.pairings[game.round]?.phase !== 'cut'
        );
        const scored = () =>
            withTiebreakers(
                buildRecords(
                    tournament.entries.map((entry) => ({
                        playerId: entry.playerId,
                        dropped: entry.dropped,
                    })),
                    swissGames.map((game) => ({
                        ...game,
                        participants: game.participants.map((participant) => ({
                            ...participant,
                            seat: participant.meta?.seat,
                        })),
                    })),
                    { scoring: config.scoring, byes: byesOf(config) }
                ),
                { scoring: config.scoring }
            );

        if (phase === 'swiss' && swissRoundsPlayed < plannedRounds) {
            const records = scored();
            const paired =
                config.structure === 'pods'
                    ? pairPods(records, { round, seed: config.seed })
                    : pairSwiss(records, { round, seed: config.seed });
            tables = paired.tables;
            byes = paired.byes;
            pairings[round] = { phase: 'swiss', tables, byes, rematches: paired.rematches };
        } else if (phase === 'swiss' && plannedCut > 0) {
            const standings = computeTournamentStandings(
                tournament.entries.map((entry) => ({
                    playerId: entry.playerId,
                    dropped: entry.dropped,
                })),
                swissGames,
                { scoring: config.scoring, byes: byesOf(config) }
            ).filter((row) => !row.dropped);
            const seeds = standings.slice(0, plannedCut).map((row) => row.playerId);
            if (seeds.length < 2) {
                throw new HttpError(400, 'Not enough players for a top cut');
            }
            tables = config.structure === 'pods' ? podCutTables(seeds) : cutPairings(seeds);
            if (!tables.length) {
                throw new HttpError(400, 'Top cut must be 2, 4 or 8 players (4 or 16 for pods)');
            }
            phase = 'cut';
            pairings[round] = { phase: 'cut', tables, byes: [], seeds };
        } else if (phase === 'cut') {
            const previous = pairings[current];
            const winners = cutWinners(previous.tables, currentGames);
            if (!winners) {
                throw new HttpError(409, 'Finish every table of this round first');
            }
            if (winners.length < 2) {
                throw new HttpError(409, 'The top cut is complete. Finish the tournament.');
            }
            tables =
                config.structure === 'pods'
                    ? [winners]
                    : winners.reduce(
                          (list, playerId, index) =>
                              index % 2 ? list : [...list, [playerId, winners[index + 1]]],
                          []
                      );
            pairings[round] = { phase: 'cut', tables, byes: [] };
        } else {
            throw new HttpError(409, 'All rounds are played. Finish the tournament.');
        }

        await createTables(req, tournament, round, tables, shape, transaction);
        const roundMinutes = config.roundMinutes;
        await tournament.update(
            {
                status: 'live',
                currentRound: round,
                roundEndsAt: roundMinutes ? new Date(Date.now() + roundMinutes * 60_000) : null,
                meta: {
                    ...tournament.meta,
                    pairings,
                    phase,
                    rounds: config.rounds,
                    cut: config.cut,
                },
            },
            { transaction }
        );
        await audit(req, transaction, {
            action: 'pair',
            entityType: 'tournament',
            entityId: tournament.id,
            placeId: tournament.leaderboard.placeId,
            summary: `${tournament.name} · round ${round}`,
            after: pairings[round],
        });
    });

    return getTournament(id, req.user);
};

// Removes the current round's pairing and its untouched tables, so it can be paired again.
const unpairRound = async (req, id) => {
    await sequelize.transaction(async (transaction) => {
        const { tournament, games } = await loadForPairing(id, transaction);
        assertCanManage(req.user, tournament, 'this tournament');
        const config = configOf(tournament, tournament.leaderboard);
        const round = tournament.currentRound;

        if (!config.pairings[round]) {
            throw new HttpError(400, 'This round was not paired automatically');
        }

        const roundGames = games.filter((game) => game.round === round);
        if (roundGames.some((game) => game.status === 'completed')) {
            throw new HttpError(409, 'Results were already entered for this round');
        }

        await ScoreboardGame.destroy({
            where: { id: { [Op.in]: roundGames.map((game) => game.id) } },
            transaction,
        });
        const pairings = { ...config.pairings };
        const wasCutStart = pairings[round].phase === 'cut' && pairings[round - 1]?.phase !== 'cut';
        delete pairings[round];
        await tournament.update(
            {
                currentRound: round - 1,
                roundEndsAt: null,
                meta: {
                    ...tournament.meta,
                    pairings,
                    phase: wasCutStart ? 'swiss' : config.phase,
                },
            },
            { transaction }
        );
        await audit(req, transaction, {
            action: 'unpair',
            entityType: 'tournament',
            entityId: tournament.id,
            placeId: tournament.leaderboard.placeId,
            summary: `${tournament.name} · round ${round}`,
        });
    });

    return getTournament(id, req.user);
};

module.exports = {
    pairNextRound,
    unpairRound,
    getTournament,
    createTournament,
    updateTournament,
    updateEntries,
    deleteTournament,
};

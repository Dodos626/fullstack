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
const { getFormat, tournamentKindsFor, tournamentRulesFor } = require('../games');
const {
    SCORING,
    configFor,
    computeTournamentStandings,
    buildRecords,
    withTiebreakers,
    pairSwiss,
    pairPods,
    cutPairings,
    podCutTables,
    podCutWaiting,
    cutWinners,
    finalTables,
    bracketTemplate,
    draftPods,
    draftFirstRound,
    draftPlayoff,
    CUT_SIZES,
    cutSizeFor,
    recommendedRounds,
    recommendedCut,
    recommendedPodRounds,
    recommendedPodCut,
} = require('../scoreboard.tournament');
const { roundRobinStandings } = require('../scoreboard.brackets');
const { computeStandings } = require('../scoreboard.stats');
const {
    isElimination,
    elimOptions,
    pairBracketRound,
    roundRobinRound,
    eliminationBracket,
} = require('./brackets.service');
const { HttpError, notFound } = require('../scoreboard.errors');
const {
    signupOf,
    signupBlock,
    isPublicDraft,
    canSee,
    tournamentIcs,
} = require('../scoreboard.signup');
const { perRound, lateAfterUnpair } = require('../scoreboard.rounds');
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
    loadStatGames,
} = require('./shared');
const { getClub } = require('./club.service');
const { notifyTournament, roundTables } = require('./push.service');
const { pairedMessages } = require('../scoreboard.notify');

// Tournament configuration lives in `meta`:
//   structure: 'swiss' | 'draft' | 'pods' | 'tables' | 'manual'
//   plan:      { rounds, cut } fixed when round 1 is paired, so drops don't change it
//   pods:      draft pods, [[playerId in draft seat order]], set when round 1 is paired
//   scoring:   'mtr' | 'fab' | 'cedh' | 'placement' | 'vp'
//   rounds:    planned Swiss rounds; cut: top-cut size (0 = none)
//   roundMinutes: default round timer
//   pairings:  { [round]: { tables: [[playerId…]], byes: [playerId], phase: 'swiss'|'cut' } }
//   phase:     'swiss' | 'cut' | 'done'
//   table:     for 'tables', seats per table by game shape (from the game's rules)
//   placement: points by finishing place for 'vp' scoring (from the game's rules)
const configOf = (tournament, leaderboard) => {
    const meta = tournament.meta || {};
    const kind = tournamentKindsFor(leaderboard.gameType, leaderboard.format).find(
        (entry) => entry.id === tournament.kind
    );
    const definition = getFormat(leaderboard.gameType, leaderboard.format);
    const rules = definition?.tournament || {};
    const structure = meta.structure || kind?.structure || 'manual';
    // Board game tables play the shape chosen for the event (Uprising: free-for-all or 3v3).
    const shape = meta.shape || leaderboard.defaultShape;
    return {
        structure,
        scoring:
            meta.scoring ||
            kind?.scoring ||
            (structure === 'pods' ? 'cedh' : leaderboard.gameType === 'fab' ? 'fab' : 'mtr'),
        rounds: meta.rounds ?? null,
        cut: meta.cut ?? null,
        plan: meta.plan || null,
        pods: meta.pods || null,
        roundMinutes: meta.roundMinutes ?? kind?.roundMinutes ?? null,
        seed: meta.seed ?? tournament.id,
        pairings: meta.pairings || {},
        phase: meta.phase || 'swiss',
        shape: rules.table?.[shape] ? shape : 'ffa',
        // Magic matches: the event's best-of, else the leaderboard's, else the format's.
        bestOf: definition?.bestOf
            ? (meta.bestOf ?? leaderboard.pointsConfig?.bestOf ?? definition.bestOf)
            : null,
        table: rules.table?.[shape] || rules.table?.ffa || null,
        defaultRounds: rules.rounds ?? null,
        placement: rules.placement || null,
        // Round robin: the schedule fixed at round 1. Elimination: options and seeds.
        schedule: meta.schedule || null,
        elim: elimOptions(meta),
        bracketSeeds: meta.bracketSeeds || null,
    };
};

// Points for each finishing place and result, from the game's rules where it has them.
// A bye in a VP event scores like the first place in the bottom half of a table
// (Dune 2, TI4 1, Catan 0, Uprising teams the losing team's points), never like a win.
const pointsOf = (config) => {
    if (config.scoring !== 'vp' || !config.placement) {
        return undefined;
    }
    const seats = config.table?.fixed ? 2 : config.table?.size || config.placement.length;
    return {
        placement: config.placement,
        win: config.placement[0],
        bye: Number(config.placement[Math.floor(seats / 2)]) || 0,
    };
};

const scoringOptions = (config) => ({
    scoring: config.scoring,
    points: pointsOf(config),
    byes: perRound(config.pairings, 'byes'),
    losses: perRound(config.pairings, 'losses'),
});

// Whether players can still join after round 1, and which rounds they missed: every
// paired round, as they can't be seated in one any more (unless the organiser seats them
// by hand, which takes them off that round's list). Their missed-round byes count as
// byes, so Swiss gives them a pairing bye only after everyone else has had one.
// Fixed schedules (round robin, draft pods, brackets) and top cuts can't take late players.
const lateEntry = (tournament, config) => {
    const paired = Object.keys(config.pairings)
        .map(Number)
        .sort((a, b) => a - b);
    if (!paired.length || config.structure === 'manual') return { late: false, rounds: [] };
    const fixed =
        ['roundrobin', 'draft'].includes(config.structure) ||
        isElimination(config.structure) ||
        paired.some((round) => config.pairings[round].phase !== 'swiss');
    return { late: true, allowed: !fixed, rounds: paired };
};

// Board game tables: the game's preliminary rounds (or one round per 4 players, up to 3),
// then a final table once there are enough players for two full tables.
const recommendTables = (config, players) => {
    const size = config.table?.size || 4;
    return {
        rounds: config.defaultRounds || Math.min(3, Math.max(1, Math.ceil(players / 4))),
        cut: players >= size * 2 && !config.table?.fixed ? size : 0,
    };
};

// Draft: three rounds (a pod of 8 plays three), no cut unless the organiser adds the
// top 8 draft playoff.
// Round robin: one round per opponent (plus a sit-out round when odd), no cut by default.
// Elimination: one round per bracket round; double elimination about twice that.
const bracketRounds = (players) => Math.ceil(Math.log2(Math.max(2, players)));
const RECOMMEND = {
    roundrobin: (config, players) => ({
        rounds: config.schedule?.length || Math.max(1, players % 2 ? players : players - 1),
        cut: 0,
    }),
    elimination: (config, players) => ({ rounds: bracketRounds(players), cut: 0 }),
    double: (config, players) => ({ rounds: bracketRounds(players) * 2 + 1, cut: 0 }),
    tables: recommendTables,
    pods: (config, players) => ({
        rounds: recommendedPodRounds(players),
        cut: recommendedPodCut(players),
    }),
    draft: () => ({ rounds: 3, cut: 0 }),
};
const recommend = (config, players) =>
    (
        RECOMMEND[config.structure] ||
        ((_, count) => ({ rounds: recommendedRounds(count), cut: recommendedCut(count) }))
    )(config, players);

// The rounds and cut being played: fixed at round 1 (MTR 10.2: once announced, it
// doesn't change), recommended until then.
const planOf = (config, players) => {
    const recommended = recommend(config, players);
    return {
        rounds: config.rounds || config.plan?.rounds || recommended.rounds,
        cut: config.cut ?? config.plan?.cut ?? recommended.cut,
    };
};

// Cut sizes this structure can play (board game finals: one table of the game's size).
const CUT_ERRORS = {
    pods: 'Commander pods cut to 4, 10 or 16 players',
    draft: 'A draft cuts to the top 8 or plays no cut',
    roundrobin: 'A round robin cuts to the top 2 or 4, or plays no cut',
    elimination: 'An elimination bracket has no top cut',
    double: 'An elimination bracket has no top cut',
};
const assertCut = (structure, cut) => {
    const allowed = CUT_SIZES[structure];
    if (cut === null || cut === undefined || !allowed) {
        return;
    }
    if (!allowed.includes(Number(cut))) {
        throw new HttpError(400, CUT_ERRORS[structure] || 'The top cut is 2, 4 or 8 players');
    }
};

// Hidden leaderboards and drafts without open sign-up are for members only.
const assertVisible = (tournament, viewer) => {
    if (!tournament || !canSee(tournament, tournament.leaderboard, isEditor(viewer))) {
        throw notFound('Tournament');
    }
};

// A tournament the user may change, locked for the rest of the transaction.
const loadManaged = async (
    req,
    id,
    transaction,
    include = [{ model: ScoreboardLeaderboard, as: 'leaderboard' }]
) => {
    const tournament = await ScoreboardTournament.findByPk(id, {
        include,
        transaction,
        lock: { level: transaction.LOCK.UPDATE, of: ScoreboardTournament },
    });
    if (!tournament) {
        throw notFound('Tournament');
    }
    assertCanManage(req.user, tournament, 'this tournament');
    return tournament;
};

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
    signup: signupOf(tournament),
    prizes: tournament.meta?.prizes || [],
});

const sortPrizes = (prizes) => [...prizes].sort((a, b) => a.place - b.place);

const signupMeta = (signup) => ({
    open: signup.open,
    closesAt: signup.open && signup.closesAt ? new Date(signup.closesAt).toISOString() : null,
});

const assertKind = (leaderboard, kind) => {
    if (
        !tournamentKindsFor(leaderboard.gameType, leaderboard.format).some(
            (entry) => entry.id === kind
        )
    ) {
        throw new HttpError(400, 'Unknown tournament type for this game');
    }
};

// Structure and scoring must suit the game (no Swiss for Catan, no MTR for TI4).
const assertRules = (leaderboard, { structure, scoring, shape, cut }) => {
    const rules = tournamentRulesFor(leaderboard.gameType, leaderboard.format);
    assertCut(structure, cut);
    if (shape && !rules.shapes.includes(shape)) {
        throw new HttpError(400, 'This game cannot be played that way in a tournament');
    }
    if (structure && !rules.structures.includes(structure)) {
        throw new HttpError(400, 'That tournament structure does not fit this game');
    }
    if (scoring && structure !== 'manual' && !rules.scoring.includes(scoring)) {
        throw new HttpError(400, 'That scoring does not fit this game');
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

    assertVisible(tournament, viewer);
    const self = viewer
        ? await ScoreboardPlayer.findOne({ where: { userId: viewer.id }, attributes: ['id'] })
        : null;

    const games = (
        await ScoreboardGame.findAll({
            where: { tournamentId: tournament.id },
            include: gameIncludes({ withLeaderboard: false }),
            order: [
                ['round', 'ASC'],
                ['tableNumber', 'ASC'],
                ['id', 'ASC'],
            ],
        })
    ).map((game) => game.get({ plain: true }));
    const config = configOf(tournament, tournament.leaderboard);
    const pointsConfig =
        config.structure === 'manual'
            ? tournament.leaderboard.pointsConfig
            : { ...SCORING[config.scoring], ...pointsOf(config), participation: 0 };
    const swissGames = games.filter(
        (game) =>
            game.status === 'completed' && (config.pairings[game.round]?.phase || 'swiss') !== 'cut'
    );
    const entrantList = tournament.entries.map((entry) => ({
        playerId: entry.playerId,
        dropped: entry.dropped,
    }));
    const rankRows =
        config.structure === 'roundrobin' ? roundRobinStandings : computeTournamentStandings;
    const standings = rankRows(
        entrantList,
        swissGames.map((game) => ({
            ...game,
            participants: game.participants.map((participant) => ({
                ...participant,
                seat: participant.meta?.seat,
            })),
        })),
        scoringOptions(config)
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
            ...(config.structure === 'roundrobin' ? { h2h: row.h2h } : {}),
            omwp: row.omwp,
            gwp: row.gwp,
            ogwp: row.ogwp,
            mwp: row.mwp,
            cmp: row.cmp,
            mlp: row.mlp,
            omlp: row.omlp,
            ...(config.scoring === 'vp'
                ? { totalVp: row.totalVp, vpShare: row.vpShare, seconds: row.seconds }
                : {}),
        },
        form: Object.keys(row.roundResults)
            .sort((a, b) => a - b)
            .map(
                (round) =>
                    ({ win: 'W', loss: 'L', draw: 'D', bye: config.scoring === 'vp' ? 'D' : 'W' })[
                        row.roundResults[round]
                    ]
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
    // Round-robin rounds can consist entirely of forfeits after drops, leaving no
    // game rows. Still expose the scheduled round so controls and sit-outs stay usable.
    for (const round of Object.keys(config.pairings)) {
        if (!rounds.has(Number(round))) rounds.set(Number(round), []);
    }

    const plan = config.plan || planOf({ ...config, rounds: null, cut: null }, activeCount);
    const bracket = isElimination(config.structure)
        ? eliminationBracket(
              config,
              games,
              entrantList.filter((entry) => !entry.dropped),
              dropped
          )
        : buildBracket(
              config,
              plan,
              games,
              standings.filter((row) => !dropped.has(row.playerId))
          );
    // Elimination standings follow the bracket: final placings (1, 2, 3-4, 5-8…), not points.
    if (bracket?.placements) {
        const placeOf = (row) => bracket.placements[row.playerId]?.rank ?? Infinity;
        standings.sort((a, b) => placeOf(a) - placeOf(b) || a.rank - b.rank);
        for (const row of standings) {
            row.rank = bracket.placements[row.playerId]?.rank ?? row.rank;
            row.place = bracket.placements[row.playerId]?.label ?? null;
        }
    }

    return {
        tournament: serializeTournament(tournament),
        leaderboard: serializeLeaderboard(tournament.leaderboard),
        bracket,
        entrants: tournament.entries
            .map((entry) => ({
                ...serializePlayer(entry.player, { viewer }),
                dropped: entry.dropped,
                selfSignup: Boolean(entry.meta?.selfSignup),
                late: entry.meta?.late || null,
            }))
            .sort((a, b) => a.displayName.localeCompare(b.displayName)),
        // The viewer's own sign-up: whether they're in, and why they can't join or leave.
        signup: {
            ...signupOf(tournament),
            entered: Boolean(self && tournament.entries.some((e) => e.playerId === self.id)),
            blocked: viewer ? signupBlock(tournament, { player: self }) : 'login',
        },
        standings: (await attachPlayers(standings, { viewer })).map((row) => ({
            ...row,
            dropped: dropped.has(row.playerId),
        })),
        structure: {
            ...config,
            seed: undefined,
            defaultRounds: undefined,
            // The plan being played: fixed at round 1, recommended before that.
            recommended: plan,
            planFixed: Boolean(config.plan),
            draftPods: config.pods || null,
            bracketSeeds: undefined,
            byes: config.pairings[tournament.currentRound]?.byes || [],
            // Whether organisers can still add players, and must choose bye or loss.
            lateEntry: (({ late, allowed }) => ({ late, allowed: Boolean(allowed) }))(
                lateEntry(tournament, config)
            ),
            currentPhase: config.pairings[tournament.currentRound]?.phase || null,
            paired: Boolean(config.pairings[tournament.currentRound]),
        },
        rounds: [...rounds.entries()]
            .sort(([a], [b]) => a - b)
            .map(([round, roundGames]) => ({
                round,
                phase: config.pairings[round]?.phase || 'swiss',
                byes: config.pairings[round]?.byes || [],
                losses: config.pairings[round]?.losses || [],
                // Round robin: who sits out; elimination: the bracket match of each table.
                ...(config.pairings[round]?.rest ? { rest: config.pairings[round].rest } : {}),
                ...(config.pairings[round]?.matches
                    ? { matches: config.pairings[round].matches }
                    : {}),
                games: roundGames,
            })),
        serverTime: new Date().toISOString(),
    };
};

// The Swiss → top cut flow for the bracket chart. Each cut round lists its tables with the
// players (or the seed / earlier table they come from while still unknown) and the winner
// once the table is finished. Null for events without a cut.
const buildBracket = (config, plan, games, standings) => {
    if (config.structure === 'manual') return null;
    const pairedSeeds = Object.values(config.pairings).find((entry) => entry.seeds)?.seeds;
    const cut = pairedSeeds?.length ?? config.cut ?? plan.cut;
    const template = bracketTemplate({ structure: config.structure, cut, table: config.table });
    if (!template.length) return null;
    const cutRounds = Object.keys(config.pairings)
        .map(Number)
        .filter((round) => config.pairings[round].phase === 'cut')
        .sort((a, b) => a - b);
    // Before the cut: the current Swiss standings show who would make it.
    const seeds = pairedSeeds || null;
    const projected = seeds ? null : standings.filter((row) => row.games > 0);
    const seedPlayer = (seed) => seeds?.[seed - 1] ?? projected?.[seed - 1]?.playerId ?? null;
    const seedOf = (playerId) => (seeds ? seeds.indexOf(playerId) + 1 || null : null);
    const rounds = [];
    template.forEach((step, index) => {
        const round = cutRounds[index] ?? null;
        const actual = round ? config.pairings[round] : null;
        const roundGames = games.filter((game) => game.round === round);
        const tables = step.tables.map((slots, tableIndex) => {
            const ids = actual?.tables?.[tableIndex];
            const game =
                ids &&
                roundGames.find((entry) =>
                    ids.every((id) => entry.participants.some((p) => p.playerId === id))
                );
            const winner =
                game?.status === 'completed' ? cutWinners([ids], [game], seeds || [])?.[0] : null;
            return {
                gameId: game?.id ?? null,
                winnerId: winner ?? null,
                slots: ids
                    ? ids.map((playerId) => ({ playerId, seed: seedOf(playerId) }))
                    : slots.map((slot) => {
                          if (slot.seed) {
                              return { seed: slot.seed, playerId: seedPlayer(slot.seed) };
                          }
                          const from = rounds[index - 1]?.tables[slot.from];
                          return {
                              from: slot.from + 1,
                              playerId: from?.winnerId ?? null,
                              seed: from?.winnerId ? seedOf(from.winnerId) : null,
                          };
                      }),
            };
        });
        rounds.push({
            round,
            tables,
            waiting: step.waiting.map((slot) => ({
                seed: slot.seed,
                playerId: seedPlayer(slot.seed),
            })),
        });
    });

    const champion = rounds.at(-1).tables.length === 1 ? rounds.at(-1).tables[0].winnerId : null;
    return {
        swissRounds: config.rounds || plan.rounds,
        swissPlayed: Object.values(config.pairings).filter((entry) => entry.phase !== 'cut').length,
        cut,
        projected: !seeds,
        rounds,
        championId: champion,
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

        assertKind(leaderboard, input.kind);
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

        const kind = tournamentKindsFor(leaderboard.gameType, leaderboard.format).find(
            (entry) => entry.id === input.kind
        );
        // The tournament type sets the game's rules; the organiser can still adjust them.
        const structure = input.structure || kind?.structure || 'manual';
        const scoring = input.scoring || kind?.scoring;
        assertRules(leaderboard, { structure, scoring, shape: input.shape, cut: input.cut });
        const tournament = await ScoreboardTournament.create(
            {
                leaderboardId: leaderboard.id,
                name: input.name,
                kind: input.kind,
                notes: input.notes ?? null,
                startsAt: input.startsAt || new Date(),
                meta: {
                    structure,
                    scoring,
                    ...(input.shape ? { shape: input.shape } : {}),
                    ...(input.bestOf ? { bestOf: input.bestOf } : {}),
                    ...(isElimination(structure) && input.elim ? { elim: input.elim } : {}),
                    rounds: input.rounds ?? kind?.rounds ?? null,
                    cut: input.cut ?? kind?.cut ?? null,
                    roundMinutes: input.roundMinutes ?? kind?.roundMinutes ?? null,
                    ...(input.signup ? { signup: signupMeta(input.signup) } : {}),
                    ...(input.prizes?.length ? { prizes: sortPrizes(input.prizes) } : {}),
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

// Once an automatically paired event has rounds, the round counter belongs to pairing
// and the scoring to the standings already played.
const assertPairedUnchanged = (tournament, input) => {
    const meta = tournament.meta || {};
    if ((meta.structure || 'manual') === 'manual' || !Object.keys(meta.pairings || {}).length) {
        return;
    }
    if (input.currentRound !== undefined && input.currentRound !== tournament.currentRound) {
        throw new HttpError(409, 'Rounds of this tournament are paired: use pair or unpair');
    }
    if (
        input.scoring !== undefined &&
        input.scoring !== configOf(tournament, tournament.leaderboard).scoring
    ) {
        throw new HttpError(409, 'The scoring cannot change after rounds are paired');
    }
};

const updateTournament = async (req, id, input) => {
    await sequelize.transaction(async (transaction) => {
        const tournament = await loadManaged(req, id, transaction);
        assertPairedUnchanged(tournament, input);

        if (input.kind) {
            assertKind(tournament.leaderboard, input.kind);
        }
        assertRules(tournament.leaderboard, {
            structure: input.structure ?? tournament.meta?.structure,
            scoring: input.scoring,
            cut: input.cut,
        });

        const before = plain(tournament);
        delete before.leaderboard;
        const changes = { ...input };
        delete changes.roundMinutes;
        const metaKeys = [
            'structure',
            'scoring',
            'rounds',
            'cut',
            'defaultRoundMinutes',
            'bestOf',
            'elim',
            'signup',
            'prizes',
        ];
        for (const key of metaKeys) {
            delete changes[key];
        }
        if (metaKeys.some((key) => input[key] !== undefined)) {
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
            if (input.bestOf !== undefined) meta.bestOf = input.bestOf;
            if (input.elim !== undefined) {
                // Seeding is fixed with the bracket; the 3rd place match and reset are
                // fixed with it too, as they change which matches exist.
                if (
                    meta.bracketSeeds &&
                    JSON.stringify(elimOptions({ elim: input.elim })) !==
                        JSON.stringify(elimOptions(meta))
                ) {
                    throw new HttpError(409, 'Bracket options cannot change after round 1');
                }
                meta.elim = input.elim;
            }
            if (input.defaultRoundMinutes !== undefined) {
                meta.roundMinutes = input.defaultRoundMinutes;
            }
            if (input.signup !== undefined) meta.signup = signupMeta(input.signup);
            if (input.prizes !== undefined) meta.prizes = sortPrizes(input.prizes);
            changes.meta = meta;
        }

        // Manual events open round 1 on start; paired events stay at 0 until round 1 is
        // paired (pairing would otherwise call it round 2).
        if (
            input.status === 'live' &&
            tournament.status !== 'live' &&
            tournament.currentRound === 0 &&
            (tournament.meta?.structure || 'manual') === 'manual'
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
        const tournament = await loadManaged(req, id, transaction);
        const config = configOf(tournament, tournament.leaderboard);

        if (input.add.length) {
            const found = await ScoreboardPlayer.count({
                where: { id: { [Op.in]: input.add } },
                transaction,
            });
            if (found !== new Set(input.add).size) {
                throw new HttpError(400, 'One or more players do not exist');
            }
            const existing = new Set(
                (
                    await ScoreboardTournamentPlayer.findAll({
                        where: { tournamentId: id, playerId: { [Op.in]: input.add } },
                        attributes: ['playerId'],
                        transaction,
                    })
                ).map((entry) => entry.playerId)
            );
            const added = [...new Set(input.add)].filter((playerId) => !existing.has(playerId));

            // After round 1 the organiser decides how the missed rounds count.
            const late = lateEntry(tournament, config);
            if (late.late && added.length) {
                if (!late.allowed) {
                    throw new HttpError(
                        409,
                        'Players can no longer join this tournament: its schedule or bracket is fixed'
                    );
                }
                if (!input.lateResult) {
                    throw new HttpError(
                        400,
                        'Choose whether the missed rounds count as byes or losses'
                    );
                }
                const key = input.lateResult === 'bye' ? 'byes' : 'losses';
                const pairings = { ...config.pairings };
                for (const round of late.rounds) {
                    pairings[round] = {
                        ...pairings[round],
                        [key]: [...new Set([...(pairings[round][key] || []), ...added])],
                    };
                }
                await tournament.update(
                    { meta: { ...tournament.meta, pairings } },
                    { transaction }
                );
            }

            await ScoreboardTournamentPlayer.bulkCreate(
                added.map((playerId) => ({
                    tournamentId: id,
                    playerId,
                    ...(late.late
                        ? {
                              meta: {
                                  late: { from: late.rounds.at(-1) + 1, missed: input.lateResult },
                              },
                          }
                        : {}),
                })),
                { transaction }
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
            // A late player removed again takes their missed-round byes and losses along.
            const removed = new Set(input.remove);
            const lists = (round) => [round.byes || [], round.losses || []];
            if (
                Object.values(config.pairings).some((round) =>
                    lists(round).some((list) => list.some((playerId) => removed.has(playerId)))
                )
            ) {
                const pairings = Object.fromEntries(
                    Object.entries(config.pairings).map(([round, entry]) => [
                        round,
                        {
                            ...entry,
                            byes: (entry.byes || []).filter((playerId) => !removed.has(playerId)),
                            ...(entry.losses
                                ? {
                                      losses: entry.losses.filter(
                                          (playerId) => !removed.has(playerId)
                                      ),
                                  }
                                : {}),
                        },
                    ])
                );
                await tournament.update(
                    { meta: { ...tournament.meta, pairings } },
                    { transaction }
                );
            }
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
        const tournament = await loadManaged(req, id, transaction);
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

const loadForPairing = async (req, id, transaction) => {
    const tournament = await loadManaged(req, id, transaction, [
        { model: ScoreboardLeaderboard, as: 'leaderboard' },
        { model: ScoreboardTournamentPlayer, as: 'entries' },
    ]);
    const games = await ScoreboardGame.findAll({
        where: { tournamentId: id },
        include: [{ model: ScoreboardGameParticipant, as: 'participants' }],
        transaction,
    });
    return { tournament, games: games.map((game) => game.get({ plain: true })) };
};

// Creates a round's tables as pending games. Uprising-style `teams` tables split into two
// teams of equal size, seated alternately.
const createTables = async (req, tournament, round, tables, shape, transaction) => {
    if (!tables.length) return;
    const teams = shape === 'teams' ? 2 : null;
    const games = await ScoreboardGame.bulkCreate(
        tables.map((_, index) => ({
            leaderboardId: tournament.leaderboardId,
            tournamentId: tournament.id,
            round,
            tableNumber: index + 1,
            shape,
            status: 'pending',
            playedAt: new Date(),
            meta: {},
            createdById: req.user.id,
        })),
        { transaction, returning: true }
    );
    await ScoreboardGameParticipant.bulkCreate(
        tables.flatMap((players, index) =>
            players.map((playerId, seat) => ({
                gameId: games[index].id,
                playerId,
                team: teams ? (seat % teams) + 1 : null,
                meta: shape === '1v1' ? {} : { seat: seat + 1 },
            }))
        ),
        { transaction }
    );
};

const shapeOf = (config) => ({ tables: config.shape, pods: 'ffa' })[config.structure] || '1v1';

const minimumPlayers = (config) =>
    ({ tables: config.table?.fixed ? config.table.size : config.table?.min || 3, pods: 3 })[
        config.structure
    ] ?? 2;

// Each pairing step returns { tables, byes, pairing, phase?, extraMeta? }, where `pairing`
// is the round's entry in meta.pairings.

// Elimination: the bracket is seeded at round 1; each round pairs every match whose
// players are known, so a double-elimination round mixes both brackets.
const pairElimination = async ({ config, tournament, round, games, dropped, active }) => {
    const ranking =
        !config.bracketSeeds && config.elim.seeding === 'leaderboard'
            ? await leaderboardRanking(tournament.leaderboardId)
            : [];
    const paired = pairBracketRound(config, {
        round,
        games,
        dropped,
        playerIds: active.map((entry) => entry.playerId),
        ranking,
    });
    return {
        tables: paired.tables,
        byes: [],
        pairing: { phase: 'elim', tables: paired.tables, byes: [], matches: paired.matches },
        phase: 'elim',
        extraMeta: { bracketSeeds: paired.seeds },
    };
};

const pairRoundRobin = ({ config, round, active, dropped }) => {
    const { tables, byes, rest, schedule } = roundRobinRound(config, { round, active, dropped });
    return {
        tables,
        byes,
        pairing: { phase: 'swiss', tables, byes, rest },
        extraMeta: { schedule },
    };
};

// Draft pods with draft seats; round 1 across the table, then Swiss inside each pod
// (MTR 7.6). Table numbers continue from pod to pod.
const pairDraft = ({ config, round, active, entrants, swissRoundsPlayed, scored }) => {
    const seats =
        config.pods ||
        draftPods(
            active.map((entry) => entry.playerId),
            { seed: config.seed }
        );
    const tables = [];
    const byes = [];
    for (const pod of seats) {
        const inPod = pod.filter((id) => active.some((entry) => entry.playerId === id));
        const paired =
            swissRoundsPlayed === 0
                ? draftFirstRound(inPod)
                : pairSwiss(scored(entrants.filter((entry) => pod.includes(entry.playerId))), {
                      round,
                      seed: config.seed,
                  });
        tables.push(...paired.tables);
        byes.push(...paired.byes);
    }
    return { tables, byes, pairing: { phase: 'swiss', tables, byes }, extraMeta: { pods: seats } };
};

// Swiss 1v1, Commander pods and board game tables, paired by points.
const pairByPoints = ({ config, round, scored }) => {
    const records = scored();
    const paired =
        config.structure === 'pods' || config.structure === 'tables'
            ? pairPods(records, {
                  round,
                  seed: config.seed,
                  table: config.structure === 'tables' ? config.table : undefined,
                  // Competitive pods give byes (TopDeck); casual nights seat everyone in
                  // pods of 3 or 4.
                  byes: config.structure === 'pods' && config.scoring === 'cedh',
                  win: configFor({ scoring: config.scoring, points: pointsOf(config) }).win,
              })
            : pairSwiss(records, { round, seed: config.seed });
    const { tables, byes } = paired;
    return { tables, byes, pairing: { phase: 'swiss', tables, byes } };
};

const CUT_TABLES = {
    tables: (seeds, config) => finalTables(seeds, config.table),
    pods: podCutTables,
    draft: (seeds) => (seeds.length === 8 ? draftPlayoff(seeds) : cutPairings(seeds)),
};

// The top cut's first round. Drops can leave fewer players than the announced cut: the
// largest cut the structure allows that still fits is played instead.
const startCut = ({ config, plannedCut, swissSeeds }) => {
    const ranked = swissSeeds();
    const cut = cutSizeFor(config.structure, plannedCut, ranked.length);
    if (cut < 2) {
        throw new HttpError(
            409,
            ranked.length < 2
                ? 'Fewer than two active players remain; finish the tournament without a cut'
                : 'Too few active players remain for a top cut; finish the tournament without one'
        );
    }
    const seeds = ranked.slice(0, cut);
    const tables = (CUT_TABLES[config.structure] || cutPairings)(seeds, config);
    if (!tables.length) {
        throw new HttpError(400, 'This top cut size is not supported');
    }
    // Top 10 pods: seeds 1 and 2 wait for the final.
    const byes = config.structure === 'pods' ? podCutWaiting(seeds) : [];
    return {
        tables,
        byes,
        pairing: { phase: 'cut', tables, byes, seeds, plannedCut },
        phase: 'cut',
    };
};

// Every cut round keeps the Swiss seeding: a drawn pod goes to the higher seed, and later
// tables seat players in seed order (the highest seed starts).
const nextCutRound = ({ config, current, currentGames }) => {
    const previous = config.pairings[current];
    const seeds = Object.values(config.pairings).find((entry) => entry.seeds)?.seeds || [];
    const winners = cutWinners(previous.tables, currentGames, seeds);
    if (!winners) {
        throw new HttpError(
            409,
            currentGames.every((game) => game.status === 'completed')
                ? 'Every playoff table needs a single winner'
                : 'Finish every table of this round first'
        );
    }
    const advancing = [...(previous.byes || []), ...winners];
    if (advancing.length < 2) {
        throw new HttpError(409, 'The top cut is complete. Finish the tournament.');
    }
    const bySeed = (a, b) => seeds.indexOf(a) - seeds.indexOf(b);
    const tables =
        config.structure === 'pods' || config.structure === 'tables'
            ? [[...advancing].sort(bySeed)]
            : winners.reduce(
                  (list, playerId, index) =>
                      index % 2 ? list : [...list, [playerId, winners[index + 1]].sort(bySeed)],
                  []
              );
    return { tables, byes: [], pairing: { phase: 'cut', tables, byes: [] } };
};

const SWISS_STEPS = { roundrobin: pairRoundRobin, draft: pairDraft };

// Which step pairs the next round, or null when every round is played.
const pairingStep = ({ config, swissRoundsPlayed, plannedRounds, plannedCut }) => {
    if (isElimination(config.structure)) return pairElimination;
    if (config.phase === 'swiss' && swissRoundsPlayed < plannedRounds) {
        return SWISS_STEPS[config.structure] || pairByPoints;
    }
    if (config.phase === 'swiss' && plannedCut > 0) return startCut;
    if (config.phase === 'cut') return nextCutRound;
    return null;
};

// Pairs the next round (or the first one) according to the tournament structure and
// creates its tables as pending games. Swiss rounds come first; once the planned number
// of rounds is complete the top cut starts if one is configured.
const pairNextRound = async (req, id) => {
    await sequelize.transaction(async (transaction) => {
        const { tournament, games } = await loadForPairing(req, id, transaction);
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
        const minimum = minimumPlayers(config);

        if (active.length < minimum) {
            throw new HttpError(400, `At least ${minimum} active players are needed`);
        }

        // Rounds and cut are fixed when round 1 is paired (MTR 10.2), so later drops or
        // entries don't change the plan.
        const fixedPlan = config.plan || planOf(config, active.length);
        const plannedCut = config.cut ?? fixedPlan.cut;
        assertCut(config.structure, plannedCut);
        const entrants = tournament.entries.map((entry) => ({
            playerId: entry.playerId,
            dropped: entry.dropped,
        }));
        const swissGames = games
            .filter(
                (game) =>
                    game.status === 'completed' && config.pairings[game.round]?.phase !== 'cut'
            )
            .map((game) => ({
                ...game,
                participants: game.participants.map((participant) => ({
                    ...participant,
                    seat: participant.meta?.seat,
                })),
            }));
        const context = {
            config,
            tournament,
            games,
            current,
            currentGames,
            active,
            entrants,
            round: current + 1,
            plannedRounds: config.rounds || fixedPlan.rounds,
            plannedCut,
            swissRoundsPlayed: Object.values(config.pairings).filter(
                (entry) => entry.phase !== 'cut'
            ).length,
            dropped: new Set(
                tournament.entries.filter((entry) => entry.dropped).map((entry) => entry.playerId)
            ),
            scored: (pool = entrants) =>
                withTiebreakers(buildRecords(pool, swissGames, scoringOptions(config)), {
                    scoring: config.scoring,
                }),
            swissSeeds: () =>
                (config.structure === 'roundrobin'
                    ? roundRobinStandings
                    : computeTournamentStandings)(entrants, swissGames, scoringOptions(config))
                    .filter((row) => !row.dropped)
                    .map((row) => row.playerId),
        };
        const step = pairingStep(context);
        if (!step) {
            throw new HttpError(409, 'All rounds are played. Finish the tournament.');
        }
        const { tables, pairing, phase = config.phase, extraMeta } = await step(context);
        const { round } = context;

        await createTables(req, tournament, round, tables, shapeOf(config), transaction);
        await tournament.update(
            {
                status: 'live',
                currentRound: round,
                roundEndsAt: config.roundMinutes
                    ? new Date(Date.now() + config.roundMinutes * 60_000)
                    : null,
                meta: {
                    ...tournament.meta,
                    pairings: { ...config.pairings, [round]: pairing },
                    phase,
                    rounds: config.rounds,
                    cut: config.cut,
                    plan: fixedPlan,
                    ...extraMeta,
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
            after: pairing,
        });
    });

    // Everyone seated (and on a bye) hears about the new round once it is saved.
    notifyTournament(id, async (tournament, entries) => {
        const pairing = tournament.meta?.pairings?.[tournament.currentRound];
        return pairedMessages(
            tournament,
            entries,
            tournament.currentRound,
            await roundTables(tournament),
            pairing?.byes || []
        );
    });
    return getTournament(id, req.user);
};

// Leaderboard standings order for seeding a bracket: players with at least 3 games (the
// leaderboard's ranked players), best first.
const leaderboardRanking = async (leaderboardId) =>
    computeStandings(await loadStatGames({ leaderboardId }))
        .filter((row) => row.games >= 3)
        .map((row) => row.playerId);

// Removes the current round's pairing and its untouched tables, so it can be paired again.
const unpairRound = async (req, id) => {
    await sequelize.transaction(async (transaction) => {
        const { tournament, games } = await loadForPairing(req, id, transaction);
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
                    phase: wasCutStart || round === 1 ? 'swiss' : config.phase,
                    // Unpairing round 1 reopens the plan, draft seats, schedule and bracket.
                    ...(round === 1
                        ? { plan: null, pods: null, schedule: null, bracketSeeds: null }
                        : {}),
                },
            },
            { transaction }
        );
        // Late players can play the unpaired round now.
        for (const entry of tournament.entries) {
            const late = entry.meta?.late;
            const next = lateAfterUnpair(late, round);
            if (late && next !== late) {
                const meta = { ...entry.meta };
                if (next) meta.late = next;
                else delete meta.late;
                await entry.update({ meta }, { transaction });
            }
        }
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

const SIGNUP_ERRORS = {
    started: [409, 'Sign-up has closed: the tournament has started'],
    closed: [409, 'Sign-up is closed for this tournament'],
    deadline: [409, 'The sign-up deadline has passed'],
    noPlayer: [403, 'Your login is not linked to a player profile'],
};

// A logged-in player joins or leaves a draft tournament that is open for sign-up.
const setOwnEntry = async (req, id, join) => {
    await sequelize.transaction(async (transaction) => {
        const tournament = await ScoreboardTournament.findByPk(id, {
            include: [{ model: ScoreboardLeaderboard, as: 'leaderboard' }],
            transaction,
            lock: { level: transaction.LOCK.UPDATE, of: ScoreboardTournament },
        });
        if (
            !tournament ||
            !tournament.leaderboard.active ||
            (tournament.status === 'draft' && !isPublicDraft(tournament) && !isEditor(req.user))
        ) {
            throw notFound('Tournament');
        }
        const player = await ScoreboardPlayer.findOne({
            where: { userId: req.user.id },
            transaction,
        });
        const blocked = signupBlock(tournament, { player });
        if (blocked) throw new HttpError(...SIGNUP_ERRORS[blocked]);

        const where = { tournamentId: tournament.id, playerId: player.id };
        const entry = await ScoreboardTournamentPlayer.findOne({ where, transaction });
        if (join) {
            if (entry) return;
            await ScoreboardTournamentPlayer.create(
                { ...where, meta: { selfSignup: true, signedUpAt: new Date().toISOString() } },
                { transaction }
            );
        } else {
            if (!entry) return;
            await entry.destroy({ transaction });
        }
        await audit(req, transaction, {
            action: join ? 'join' : 'leave',
            entityType: 'tournament-entries',
            entityId: tournament.id,
            placeId: tournament.leaderboard.placeId,
            summary: `${`${player.firstName} ${player.lastName}`.trim()} · ${tournament.name}`,
            after: { playerId: player.id, joined: join },
        });
    });
    return getTournament(id, req.user);
};

// "Add to calendar": the event as an .ics file, for anyone who can see the tournament.
const tournamentCalendar = async (id, viewer, appOrigin) => {
    const tournament = await ScoreboardTournament.findByPk(id, {
        include: [{ model: ScoreboardLeaderboard, as: 'leaderboard' }],
    });
    assertVisible(tournament, viewer);
    const club = await getClub();
    return tournamentIcs({
        id: tournament.id,
        name: tournament.name,
        startsAt: tournament.startsAt,
        notes: [tournament.leaderboard.name, tournament.notes].filter(Boolean).join('\n'),
        location: club.location,
        url: appOrigin ? `${appOrigin}/tournaments/${tournament.id}` : null,
    });
};

module.exports = {
    tournamentCalendar,
    joinTournament: (req, id) => setOwnEntry(req, id, true),
    leaveTournament: (req, id) => setOwnEntry(req, id, false),
    pairNextRound,
    unpairRound,
    getTournament,
    createTournament,
    updateTournament,
    updateEntries,
    deleteTournament,
};

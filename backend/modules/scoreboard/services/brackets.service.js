// Round robin and elimination events: what to pair next and what the bracket looks like.
// State lives in the tournament's meta:
//   schedule:     round robin rounds fixed at round 1, [{ tables, rest }]
//   elim:         { seeding: 'random' | 'leaderboard', thirdPlace, reset }
//   bracketSeeds: playerId per seed fixed at round 1 (null = bye)
//   pairings[r]:  { phase: 'elim', tables, byes: [], matches: [matchId per table] }
const { HttpError } = require('../scoreboard.errors');
const { rng } = require('../scoreboard.tournament');
const {
    ELIMINATION,
    ROUND_ROBIN_MAX,
    BRACKET_MAX,
    roundRobinSchedule,
    bracketSize,
    eliminationTemplate,
    resolveBracket,
    seatOrder,
    bracketPlacements,
} = require('../scoreboard.brackets');

const isElimination = (structure) => ELIMINATION.includes(structure);

const elimOptions = (meta = {}) => ({
    seeding: meta.elim?.seeding === 'leaderboard' ? 'leaderboard' : 'random',
    thirdPlace: Boolean(meta.elim?.thirdPlace),
    reset: meta.elim?.reset !== false,
});

const templateFor = (config, seeds) =>
    eliminationTemplate({
        type: config.structure,
        size: seeds.length,
        thirdPlace: config.elim.thirdPlace,
        reset: config.elim.reset,
    });

const assignedOf = (pairings) => {
    const assigned = new Map();
    for (const [round, entry] of Object.entries(pairings)) {
        (entry.matches || []).forEach((matchId) => assigned.set(matchId, Number(round)));
    }
    return assigned;
};

const stateOf = (config, games, dropped) => {
    const seeds = config.bracketSeeds;
    const template = templateFor(config, seeds);
    return {
        template,
        state: resolveBracket(template, {
            seeds,
            assigned: assignedOf(config.pairings),
            games,
            dropped,
        }),
    };
};

// Seeds for a new bracket: random, or the leaderboard's standings order (ranked players
// first, everyone else at random after them). Seats past the field are byes.
const seedBracket = (config, playerIds, ranking = []) => {
    if (playerIds.length > BRACKET_MAX) {
        throw new HttpError(400, `A bracket takes at most ${BRACKET_MAX} players`);
    }
    const random = rng(config.seed * 11 + 5);
    const pool = [...playerIds].sort((a, b) => a - b);
    for (let index = pool.length - 1; index > 0; index -= 1) {
        const other = Math.floor(random() * (index + 1));
        [pool[index], pool[other]] = [pool[other], pool[index]];
    }
    const ranked =
        config.elim.seeding === 'leaderboard'
            ? ranking.filter((playerId) => playerIds.includes(playerId))
            : [];
    const order = [...ranked, ...pool.filter((playerId) => !ranked.includes(playerId))];
    const size = bracketSize(order.length);
    return Array.from({ length: size }, (_, index) => order[index] ?? null);
};

// The next bracket round: every match whose players are known. Matches against a dropped
// player are walkovers and never get a table.
const pairBracketRound = (config, { round, games, dropped, playerIds, ranking }) => {
    const seeds = config.bracketSeeds || seedBracket(config, playerIds, ranking);
    const { state } = stateOf({ ...config, bracketSeeds: seeds }, games, dropped);
    if (state.undecided.length) {
        throw new HttpError(409, 'Every playoff table needs a single winner');
    }
    if (!state.ready.length) {
        throw new HttpError(409, 'The bracket is complete. Finish the tournament.');
    }
    // Matches wait for their bracket round; if byes leave nothing to play, the earliest go.
    const ready = state.ready.map((matchId) => state.results.get(matchId));
    const due = ready.filter((match) => match.depth <= round);
    const earliest = Math.min(...ready.map((match) => match.depth));
    const matches = due.length ? due : ready.filter((match) => match.depth === earliest);
    return {
        seeds,
        tables: matches.map((match) => seatOrder(match, seeds)),
        matches: matches.map((match) => match.id),
    };
};

// Round robin rounds: the stored schedule, fixed at round 1. A match against a player who
// has dropped isn't played: their opponent gets a bye (a forfeit win).
const roundRobinRound = (config, { round, active, dropped }) => {
    const schedule =
        config.schedule ||
        roundRobinSchedule(
            active.map((entry) => entry.playerId),
            { seed: config.seed }
        );
    if (!config.schedule && active.length > ROUND_ROBIN_MAX) {
        throw new HttpError(400, `A round robin takes at most ${ROUND_ROBIN_MAX} players`);
    }
    const planned = schedule[round - 1];
    if (!planned) {
        throw new HttpError(409, 'All rounds are played. Finish the tournament.');
    }
    const tables = planned.tables.filter((table) => !table.some((id) => dropped.has(id)));
    const byes = planned.tables
        .filter((table) => table.some((id) => dropped.has(id)))
        .flatMap((table) => table.filter((id) => !dropped.has(id)));
    return { schedule, tables, byes, rest: planned.rest.filter((id) => !dropped.has(id)) };
};

const sourceOf = (source, numbers) =>
    source.seed
        ? { seed: source.seed }
        : source.reset
          ? { from: numbers.get('GF'), kind: source.reset === 'a' ? 'winner' : 'loser' }
          : {
                from: numbers.get(source.winner || source.loser),
                kind: source.winner ? 'winner' : 'loser',
            };

// The bracket chart for elimination events: sections (winners, losers, finals) of rounds
// of matches. Matches are numbered in play order; bye matches stay in the chart (so the
// tree keeps its shape) without a number. Before round 1 slots show seed numbers only.
const eliminationBracket = (config, games, entrants, dropped) => {
    const planned = Boolean(config.bracketSeeds);
    const seeds =
        config.bracketSeeds ||
        Array.from({ length: bracketSize(Math.max(2, entrants.length)) }, (_, index) =>
            index < entrants.length ? -(index + 1) : null
        );
    const { template, state } = stateOf({ ...config, bracketSeeds: seeds }, games, dropped);
    const seedOf = (playerId) => {
        const index = seeds.indexOf(playerId);
        return index < 0 ? null : index + 1;
    };
    const real = (playerId) => (playerId > 0 ? playerId : null);
    const numbers = new Map();
    template.matches
        .filter((match) => state.results.get(match.id).status !== 'auto')
        .forEach((match, index) => numbers.set(match.id, index + 1));
    // The match each winner moves on to, so the chart can join them.
    const next = new Map();
    for (const match of template.matches) {
        for (const source of [match.a, match.b]) {
            if (source.winner) next.set(source.winner, match.id);
        }
    }
    const tableOf = (match) => {
        const result = state.results.get(match.id);
        return {
            id: match.id,
            next: next.get(match.id) ?? null,
            number: numbers.get(match.id) ?? null,
            kind: match.kind,
            round: match.round,
            playedIn: result.playedIn ?? null,
            gameId: result.gameId ?? null,
            status: result.status,
            winnerId: result.status === 'auto' ? null : real(result.winner),
            slots: [match.a, match.b].map((source, side) => {
                const playerId = result.players[side];
                if (playerId === undefined) return sourceOf(source, numbers);
                if (playerId === null) return { bye: true };
                return { playerId: real(playerId), seed: seedOf(playerId) };
            }),
        };
    };
    const rounds = (kind) => {
        const list = new Map();
        for (const match of template.matches.filter((entry) => entry.kind === kind)) {
            list.set(match.round, [...(list.get(match.round) || []), tableOf(match)]);
        }
        return [...list.entries()].map(([round, tables]) => ({ round, tables }));
    };
    const sections = [{ key: 'W', rounds: rounds('W') }];
    if (template.type === 'double') {
        if (template.losersRounds) sections.push({ key: 'L', rounds: rounds('L') });
        sections.push({ key: 'GF', rounds: rounds('GF') });
    } else if (template.matches.some((match) => match.kind === '3P')) {
        sections.push({ key: '3P', rounds: rounds('3P') });
    }
    const complete = template.matches.every((match) =>
        ['done', 'auto', 'walkover'].includes(state.results.get(match.id).status)
    );
    const placements = planned
        ? bracketPlacements(
              template,
              state,
              seeds.filter((id) => id),
              dropped
          )
        : null;
    return {
        type: template.type,
        size: template.size,
        rounds: template.rounds,
        losersRounds: template.losersRounds || 0,
        reset: Boolean(template.reset),
        projected: !planned,
        sections,
        championId: planned ? state.championId : null,
        complete: planned && complete,
        placements: placements ? Object.fromEntries(placements) : null,
    };
};

module.exports = {
    isElimination,
    elimOptions,
    pairBracketRound,
    roundRobinRound,
    eliminationBracket,
};

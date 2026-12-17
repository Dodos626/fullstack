// Round robin and elimination brackets for 1v1 events, as pure functions.
//   roundrobin  - everyone plays everyone once (circle method), optional top 2/4 cut
//   elimination - single elimination, bracket of the next power of two, byes to top seeds
//   double      - double elimination: winners and losers brackets and a grand final
const { buildRecords, withTiebreakers, rng, SCORING } = require('./scoreboard.tournament');

const EPSILON = 1e-9;
const ELIMINATION = ['elimination', 'double'];
const ROUND_ROBIN_MAX = 32;
const BRACKET_MAX = 64;

const shuffled = (list, random) => {
    const copy = [...list];
    for (let index = copy.length - 1; index > 0; index -= 1) {
        const other = Math.floor(random() * (index + 1));
        [copy[index], copy[other]] = [copy[other], copy[index]];
    }
    return copy;
};

// Circle method: one player stays put while the others rotate a step each round, so
// every pair meets exactly once in n - 1 rounds (n rounds when odd: one player sits out
// each round). The fixed player swaps sides every round and the others alternate, so
// nobody plays first more than twice in a row. The first player listed chooses to play
// or draw. Returns [{ tables: [[a, b]], rest: [playerId] }] per round.
const roundRobinSchedule = (playerIds, { seed = 1 } = {}) => {
    const players = shuffled(playerIds, rng(seed * 7 + 3));
    if (players.length < 2) return [];
    if (players.length % 2) players.push(null);
    const last = players.length - 1;
    const half = players.length / 2;
    const rounds = [];
    for (let round = 0; round < last; round += 1) {
        const start = (round * half) % last;
        const pairs = [round % 2 ? [last, start] : [start, last]];
        for (let step = 1; step < half; step += 1) {
            pairs.push([(start + step) % last, (start - step + last) % last]);
        }
        const tables = [];
        const rest = [];
        for (const [a, b] of pairs) {
            if (players[a] === null || players[b] === null) {
                rest.push(players[a] ?? players[b]);
            } else {
                tables.push([players[a], players[b]]);
            }
        }
        rounds.push({ tables, rest });
    }
    return rounds;
};

// Round robin standings: match points, then head-to-head among the tied players (only
// when every one of them has played every other), then GW%, then OMW%. A forfeit win
// against a dropped player counts as a bye. Players share a rank when all are equal.
const roundRobinStandings = (entrants, games, options) => {
    const config = { ...(SCORING[options.scoring] || SCORING.mtr), ...options.points };
    const records = withTiebreakers(buildRecords(entrants, games, options), {
        ...options,
        tiebreak: 'mtr',
    });
    const rows = [...records.values()];
    const earned = new Map();
    for (const game of games) {
        const entries = game.participants.filter((entry) => entry.result);
        if (entries.length !== 2) continue;
        const [x, y] = entries;
        earned.set(`${x.playerId}:${y.playerId}`, Number(config[x.result]) || 0);
        earned.set(`${y.playerId}:${x.playerId}`, Number(config[y.result]) || 0);
    }
    const groups = new Map();
    for (const row of rows) {
        row.h2h = null;
        const key = Math.round(row.points * 1000);
        groups.set(key, [...(groups.get(key) || []), row]);
    }
    for (const group of groups.values()) {
        if (group.length < 2) continue;
        const allMet = group.every((row) =>
            group.every((other) => other === row || earned.has(`${row.playerId}:${other.playerId}`))
        );
        if (!allMet) continue;
        for (const row of group) {
            row.h2h = group.reduce(
                (sum, other) => sum + (earned.get(`${row.playerId}:${other.playerId}`) || 0),
                0
            );
        }
    }
    const compare = (a, b) => {
        if (Math.abs(b.points - a.points) > EPSILON) return b.points - a.points;
        if (a.h2h !== null && b.h2h !== null && Math.abs(b.h2h - a.h2h) > EPSILON) {
            return b.h2h - a.h2h;
        }
        for (const key of ['gwp', 'omwp']) {
            const diff = (b[key] ?? 0) - (a[key] ?? 0);
            if (Math.abs(diff) > EPSILON) return diff;
        }
        return 0;
    };
    rows.sort((a, b) => compare(a, b) || a.playerId - b.playerId);
    let rank = 0;
    rows.forEach((row, index) => {
        if (index === 0 || compare(rows[index - 1], row) !== 0) rank = index + 1;
        row.rank = rank;
    });
    return rows;
};

const bracketSize = (count) => {
    let size = 2;
    while (size < count) size *= 2;
    return size;
};

// Seed positions down the bracket (8: 1 8 4 5 2 7 3 6) so seeds 1 and 2 can only meet in
// the final, and the top seeds get the byes when the field isn't a power of two.
const seedOrder = (size) => {
    let order = [1];
    while (order.length < size) {
        const next = order.length * 2 + 1;
        order = order.flatMap((seed) => [seed, next - seed]);
    }
    return order;
};

// Orders tried for the losers dropping into the losers bracket; the first with the
// fewest possible rematches wins (reverse, then half swap: the usual layouts).
const DROP_ORDERS = [
    (list) => [...list].reverse(),
    (list) => [...list.slice(list.length / 2), ...list.slice(0, list.length / 2)],
    (list) => [...list.slice(list.length / 2), ...list.slice(0, list.length / 2)].reverse(),
    (list) => list,
];

// Every match of the bracket in play order: { id, kind, round, index, a, b } where a
// slot source is { seed }, { winner: matchId } or { loser: matchId }.
//   W{r}-{i}: winners bracket (the only bracket in single elimination)
//   L{r}-{i}: losers bracket. Odd rounds pair the survivors, even rounds take the losers
//             of the next winners round (reversed or swapped so they avoid rematches)
//   3P:       third place match (single elimination, optional)
//   GF, GF2:  grand final, and its reset when the losers-bracket player wins the first
const eliminationTemplate = ({ type = 'elimination', size, thirdPlace = false, reset = true }) => {
    const rounds = Math.log2(size);
    const order = seedOrder(size);
    const matches = [];
    const reach = new Map();
    // `depth`: the earliest app round a match can be played in when nobody has a bye, so
    // matches between players who had byes still wait for their bracket round.
    const depth = new Map();
    const depthOf = (source) =>
        source.seed ? 0 : source.reset ? depth.get('GF') : depth.get(source.winner || source.loser);
    const add = (match, seeds) => {
        match.depth = Math.max(depthOf(match.a), depthOf(match.b)) + 1;
        depth.set(match.id, match.depth);
        matches.push(match);
        reach.set(match.id, seeds);
    };
    const reachOf = (source) =>
        source.seed ? new Set([source.seed]) : reach.get(source.winner || source.loser);

    for (let round = 1; round <= rounds; round += 1) {
        const count = size / 2 ** round;
        for (let index = 1; index <= count; index += 1) {
            const a =
                round === 1
                    ? { seed: order[index * 2 - 2] }
                    : { winner: `W${round - 1}-${index * 2 - 1}` };
            const b =
                round === 1
                    ? { seed: order[index * 2 - 1] }
                    : { winner: `W${round - 1}-${index * 2}` };
            add(
                { id: `W${round}-${index}`, kind: 'W', round, index, a, b },
                new Set([...reachOf(a), ...reachOf(b)])
            );
        }
    }

    if (type !== 'double') {
        if (thirdPlace && size >= 4) {
            const semi = rounds - 1;
            add(
                {
                    id: '3P',
                    kind: '3P',
                    round: semi,
                    index: 1,
                    a: { loser: `W${semi}-1` },
                    b: { loser: `W${semi}-2` },
                },
                reach.get(`W${semi}-1`)
            );
        }
        return { type: 'elimination', size, rounds, matches };
    }

    const addLosers = (round, pairs) =>
        pairs.forEach(([a, b], position) =>
            add(
                { id: `L${round}-${position + 1}`, kind: 'L', round, index: position + 1, a, b },
                new Set([...reachOf(a), ...reachOf(b)])
            )
        );
    let losersRounds = 0;
    if (rounds >= 2) {
        const firstCount = size / 4;
        addLosers(
            1,
            Array.from({ length: firstCount }, (_, position) => [
                { loser: `W1-${position * 2 + 1}` },
                { loser: `W1-${position * 2 + 2}` },
            ])
        );
        losersRounds = 1;
        for (let drop = 2; drop <= rounds; drop += 1) {
            const count = size / 2 ** drop;
            const survivors = Array.from({ length: count }, (_, position) => ({
                winner: `L${losersRounds}-${position + 1}`,
            }));
            const dropping = Array.from({ length: count }, (_, position) => ({
                loser: `W${drop}-${position + 1}`,
            }));
            const overlap = (list) =>
                list.reduce((sum, source, position) => {
                    const other = reachOf(survivors[position]);
                    return sum + [...reachOf(source)].filter((seed) => other.has(seed)).length;
                }, 0);
            const best = DROP_ORDERS.map((arrange) => arrange(dropping)).reduce((chosen, list) =>
                overlap(list) < overlap(chosen) ? list : chosen
            );
            losersRounds += 1;
            addLosers(
                losersRounds,
                best.map((source, position) => [source, survivors[position]])
            );
            if (count > 1) {
                losersRounds += 1;
                addLosers(
                    losersRounds,
                    Array.from({ length: count / 2 }, (_, position) => [
                        { winner: `L${losersRounds - 1}-${position * 2 + 1}` },
                        { winner: `L${losersRounds - 1}-${position * 2 + 2}` },
                    ])
                );
            }
        }
    }
    const losersChampion = losersRounds ? { winner: `L${losersRounds}-1` } : { loser: 'W1-1' };
    add(
        {
            id: 'GF',
            kind: 'GF',
            round: 1,
            index: 1,
            a: { winner: `W${rounds}-1` },
            b: losersChampion,
        },
        new Set(order)
    );
    if (reset) {
        add(
            { id: 'GF2', kind: 'GF', round: 2, index: 1, a: { reset: 'a' }, b: { reset: 'b' } },
            new Set(order)
        );
    }
    return { type: 'double', size, rounds, losersRounds, reset, matches };
};

const winnerOf = (game) =>
    game.participants.find((entry) => entry.result === 'win')?.playerId ?? null;

// Plays the bracket forward from the seeds and the finished tables.
//   seeds:    playerId per seed (null = bye), index 0 is seed 1
//   assigned: Map matchId -> app round it was paired in
//   games:    the event's games (plain, with participants)
//   dropped:  Set of dropped players: they forfeit any match not yet paired
// Each match gets players ([a, b]; null = bye, undefined = not known yet) and a status:
//   waiting (players unknown), ready (to pair), playing, done, undecided (finished
//   without a winner), auto (bye: the other player advances), walkover (a player dropped).
const resolveBracket = (
    template,
    { seeds, assigned = new Map(), games = [], dropped = new Set() }
) => {
    const results = new Map();
    const seedOf = (playerId) => {
        const index = seeds.indexOf(playerId);
        return index < 0 ? Infinity : index + 1;
    };
    const valueOf = (source) => {
        if (source.seed) return seeds[source.seed - 1] ?? null;
        if (source.reset) {
            const final = results.get('GF');
            if (!final || final.winner === undefined) return undefined;
            // No reset when the winners-bracket player takes the first final.
            if (final.winner === final.players[0]) return null;
            return source.reset === 'a' ? final.players[0] : final.players[1];
        }
        const result = results.get(source.winner || source.loser);
        if (!result) return undefined;
        return source.winner ? result.winner : result.loser;
    };

    for (const match of template.matches) {
        const players = [valueOf(match.a), valueOf(match.b)];
        const entry = { ...match, players, winner: undefined, loser: undefined };
        results.set(match.id, entry);
        if (players.includes(undefined)) {
            entry.status = 'waiting';
            continue;
        }
        const [a, b] = players;
        if (a === null || b === null) {
            entry.status = 'auto';
            entry.winner = a ?? b;
            entry.loser = null;
            continue;
        }
        const round = assigned.get(match.id);
        if (round !== undefined) {
            entry.playedIn = round;
            const game = games.find(
                (candidate) =>
                    candidate.round === round &&
                    [a, b].every((id) =>
                        candidate.participants.some((participant) => participant.playerId === id)
                    )
            );
            entry.gameId = game?.id ?? null;
            if (game?.status !== 'completed') {
                entry.status = 'playing';
                continue;
            }
            const winner = winnerOf(game);
            if (winner === null) {
                entry.status = 'undecided';
                continue;
            }
            entry.status = 'done';
            entry.winner = winner;
            entry.loser = winner === a ? b : a;
            continue;
        }
        if (dropped.has(a) || dropped.has(b)) {
            const out =
                dropped.has(a) && dropped.has(b)
                    ? seedOf(a) < seedOf(b)
                        ? b
                        : a
                    : dropped.has(a)
                      ? a
                      : b;
            entry.status = 'walkover';
            entry.loser = out;
            entry.winner = out === a ? b : a;
            continue;
        }
        entry.status = 'ready';
    }

    let championId = null;
    if (template.type !== 'double') {
        championId = results.get(`W${template.rounds}-1`).winner ?? null;
    } else {
        const final = results.get('GF');
        if (final.winner !== undefined) {
            championId =
                final.winner === final.players[0] || !template.reset
                    ? final.winner
                    : (results.get('GF2').winner ?? null);
        }
    }
    return {
        results,
        championId,
        ready: template.matches
            .filter((match) => results.get(match.id).status === 'ready')
            .map((match) => match.id),
        undecided: template.matches
            .filter((match) => results.get(match.id).status === 'undecided')
            .map((match) => match.id),
    };
};

// The players of a ready match in seat order: the higher seed first (they choose to play
// or draw); in the grand final the winners-bracket player.
const seatOrder = (match, seeds) => {
    if (match.kind === 'GF') return match.players;
    const seedOf = (playerId) => seeds.indexOf(playerId);
    return [...match.players].sort((a, b) => seedOf(a) - seedOf(b));
};

const ALIVE = 1e6;
const CHAMPION = 1e9;

// Final placings: players knocked out later finish higher; players knocked out in the same
// round share a place (5-6, 7-8…). Everyone still in shares the top places until decided.
// Single elimination: losers of round r share that round's place; with a third place match
// the semifinal losers play for 3rd and 4th. Double elimination: placed by the
// losers-bracket round they lost in, the grand final loser is 2nd. A dropped player who
// hasn't been knocked out yet is placed last.
const bracketPlacements = (template, state, playerIds, dropped = new Set()) => {
    const keys = new Map();
    const set = (playerId, key) => playerId && keys.set(playerId, key);
    const third = state.results.get('3P');
    for (const result of state.results.values()) {
        if (result.winner === undefined) continue;
        if (result.kind === 'W') {
            if (template.type === 'double') continue;
            if (third && result.round === template.rounds - 1) {
                if (!keys.has(result.loser)) set(result.loser, template.rounds - 0.75);
                continue;
            }
            set(result.loser, result.round);
        } else if (result.kind === 'L') {
            set(result.loser, result.round);
        } else if (result.kind === '3P') {
            set(result.loser, template.rounds - 1);
            set(result.winner, template.rounds - 0.5);
        } else if (result.kind === 'GF') {
            const resetPlayed =
                result.id === 'GF' && template.reset && result.winner !== result.players[0];
            if (!resetPlayed) set(result.loser, template.losersRounds + 1);
        }
    }
    if (state.championId) set(state.championId, CHAMPION);
    const keyOf = (playerId) => keys.get(playerId) ?? (dropped.has(playerId) ? -1 : ALIVE);
    const list = playerIds.map((playerId) => ({ playerId, key: keyOf(playerId) }));
    return new Map(
        list.map(({ playerId, key }) => {
            const rank = 1 + list.filter((other) => other.key > key).length;
            const shared = list.filter((other) => other.key === key).length;
            return [
                playerId,
                { rank, label: shared > 1 ? `${rank}–${rank + shared - 1}` : String(rank) },
            ];
        })
    );
};

module.exports = {
    ELIMINATION,
    ROUND_ROBIN_MAX,
    BRACKET_MAX,
    roundRobinSchedule,
    roundRobinStandings,
    bracketSize,
    seedOrder,
    eliminationTemplate,
    resolveBracket,
    seatOrder,
    bracketPlacements,
};

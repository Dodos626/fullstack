// Tournament structures, as pure functions so they can be tested without a database.
//   swiss  - 1v1 Swiss rounds (Magic Tournament Rules / Flesh and Blood) with an
//            optional single-elimination top cut
//   pods   - multiplayer Commander pods paired by points, optional top-cut pods
//   tables - multiplayer board game tables of the game's size (TI4 6, Catan 4…), paired
//            by points like pods, with an optional final table
//   manual - tables are entered by hand (the original behaviour)
//
// Input games are plain completed tournament games:
//   { id, round, shape, participants: [{ playerId, placement, result, score, seat }] }
// For 1v1 matches `score` is games won in the match (2 and 1). Without scores a match
// win counts as 2-0 and a draw as 1-1.

// Round robin and elimination brackets live in scoreboard.brackets.js.

// Recommended Swiss rounds and top cut. Magic (MTR Appendix E) and Flesh and Blood
// share this table above 8 players; small club events play Swiss instead of the
// MTR's straight single elimination.
const recommendedRounds = (players) => {
    if (players <= 2) return 1;
    if (players <= 4) return 2;
    if (players <= 8) return 3;
    if (players <= 32) return 5;
    if (players <= 64) return 6;
    if (players <= 128) return 7;
    if (players <= 226) return 8;
    return 9;
};

const recommendedCut = (players) => (players <= 8 ? 0 : players <= 16 ? 4 : 8);

// Commander pods: the TopDeck Multiplayer Tournament Addendum's table. Below 8 players
// there is no cut; 35-64 players cut to 10 (seeds 1 and 2 straight to the final).
const recommendedPodRounds = (players) =>
    players <= 16 ? 3 : players <= 64 ? 4 : players <= 128 ? 5 : players <= 208 ? 6 : 7;

const recommendedPodCut = (players) =>
    players < 8 ? 0 : players <= 34 ? 4 : players <= 64 ? 10 : 16;

// Cut sizes each structure can play.
const CUT_SIZES = {
    swiss: [0, 2, 4, 8],
    draft: [0, 8],
    pods: [0, 4, 10, 16],
    tables: null,
    roundrobin: [0, 2, 4],
    elimination: [0],
    double: [0],
    manual: [0],
};

// The cut to play when drops leave fewer ranked players than planned: the largest size
// this structure allows that still fits (board game finals take whoever is left), or 0.
const cutSizeFor = (structure, planned, available) => {
    const allowed = CUT_SIZES[structure];
    if (!allowed) return Math.min(planned, available) >= 2 ? Math.min(planned, available) : 0;
    return Math.max(
        0,
        ...allowed.filter((size) => size >= 2 && size <= Math.min(planned, available))
    );
};

// Scoring presets.
//   mtr:       match win 3 / draw 1 / loss 0; a bye is a 2-0 win (MTR Appendix C)
//   fab:       win 1 / draw 0 / loss 0; a bye is a win (FaB tournament rules)
//   cedh:      win 5 / draw 1 to everyone in the pod / loss 0; a bye is a win
//   placement: casual pods, points by finishing place (4/3/2/1)
//   vp:        victory point games (TI4, Dune, Catan): points by finishing place, then
//              total VP, VP share of each table and second places (CATAN tournament rules)
const SCORING = {
    mtr: { win: 3, draw: 1, loss: 0, bye: 3 },
    fab: { win: 1, draw: 0, loss: 0, bye: 1 },
    cedh: { win: 5, draw: 1, loss: 0, bye: 5 },
    placement: { win: 4, draw: 1, loss: 0, bye: 4, placement: [4, 3, 2, 1, 0] },
    vp: { win: 3, draw: 1, loss: 0, bye: 1, placement: [3, 2, 1, 0] },
};

const TIEBREAK_FOR = { mtr: 'mtr', fab: 'fab', cedh: 'pods', placement: 'pods', vp: 'vp' };

const round4 = (value) => Math.round(value * 10000) / 10000;

// Tiebreakers are compared unrounded (MTR Appendix C); this tolerance only absorbs
// floating-point noise so exactly equal values compare equal.
const EPSILON = 1e-9;

// Seeded PRNG so a round's pairings are reproducible.
const rng = (seed) => {
    let state = Math.abs(Math.floor(Number(seed) || 1)) % 2147483647 || 1;
    return () => {
        state = (state * 16807) % 2147483647;
        return (state - 1) / 2147483646;
    };
};

const shuffle = (list, random) => {
    const copy = [...list];
    for (let index = copy.length - 1; index > 0; index -= 1) {
        const other = Math.floor(random() * (index + 1));
        [copy[index], copy[other]] = [copy[other], copy[index]];
    }
    return copy;
};

const configFor = ({ scoring, points }) => ({ ...(SCORING[scoring] || SCORING.mtr), ...points });

// Game points for one side of a 1v1 match: [game points, games played] where a game
// win is 3 and a drawn game 1 (MTR Appendix C).
// With the winner of every game (`games`, 'a' = first participant) drawn games count too.
const gamePointsFor = (entry, opponent, games, side) => {
    if (Array.isArray(games) && games.length) {
        const won = games.filter((game) => game === side).length;
        const drawn = games.filter((game) => game === 'draw').length;
        return [won * 3 + drawn, games.length];
    }
    const own = Number.isFinite(entry.score) ? entry.score : null;
    const other = Number.isFinite(opponent?.score) ? opponent.score : null;
    if (own !== null && other !== null && own + other > 0) {
        return [own * 3, own + other];
    }
    // An intentional draw is reported 0-0-3: three drawn games (MTR 2.5).
    if (entry.result === 'draw') return [3, 3];
    if (entry.result === 'win') return [6, 2];
    if (entry.result === 'loss') return [0, 2];
    return [3, 3];
};

// A player's share of all victory points at their table. Three-player tables add the
// average score as a fourth "dummy" player so they compare with four-player tables
// (CATAN tournament rules 1.4.3).
const vpShareOf = (entry, participants) => {
    const scores = participants.map((other) => other.score).filter(Number.isFinite);
    let total = scores.reduce((sum, score) => sum + score, 0);
    if (scores.length === 3) {
        total += Math.round(total / 3);
    }
    return total > 0 ? entry.score / total : 0;
};

// Per-player records from completed games and byes ({ [round]: [playerId] }).
const buildRecords = (entrants, games, options) => {
    const { byes = {} } = options;
    const config = configFor(options);
    const records = new Map(
        entrants.map((entrant) => [
            entrant.playerId,
            {
                playerId: entrant.playerId,
                dropped: Boolean(entrant.dropped),
                points: 0,
                wins: 0,
                draws: 0,
                losses: 0,
                matches: 0,
                byes: 0,
                gamePoints: 0,
                gamesPlayed: 0,
                totalVp: 0,
                vpShare: 0,
                seconds: 0,
                thirds: 0,
                opponents: [],
                seats: [],
                roundResults: {},
            },
        ])
    );

    for (const game of games) {
        const entries = game.participants.filter(
            (entry) => entry.result && records.has(entry.playerId)
        );

        for (const entry of entries) {
            const record = records.get(entry.playerId);
            const others = entries.filter((other) => other.playerId !== entry.playerId);
            record.matches += 1;
            record.opponents.push(...others.map((other) => other.playerId));
            record[
                `${entry.result === 'win' ? 'wins' : entry.result === 'draw' ? 'draws' : 'losses'}`
            ] += 1;
            if (Number.isInteger(game.round)) {
                record.roundResults[game.round] = entry.result;
            }

            if (Array.isArray(config.placement) && game.shape !== '1v1') {
                // Teammates share their team's place; only other teams at that place are ties.
                const tied =
                    game.shape === 'teams'
                        ? new Set(
                              entries
                                  .filter((other) => other.placement === entry.placement)
                                  .map((other) => other.team)
                          ).size
                        : entries.filter((other) => other.placement === entry.placement).length;
                const covered = config.placement.slice(
                    entry.placement - 1,
                    entry.placement - 1 + tied
                );
                record.points += covered.reduce((sum, value) => sum + Number(value || 0), 0) / tied;
            } else {
                record.points += Number(config[entry.result]) || 0;
            }

            if (game.shape === '1v1' && others.length === 1) {
                const [points, played] = gamePointsFor(
                    entry,
                    others[0],
                    game.meta?.games,
                    (game.meta?.sides?.[0] ?? game.participants[0]?.playerId) === entry.playerId
                        ? 'a'
                        : 'b'
                );
                record.gamePoints += points;
                record.gamesPlayed += played;
            }
            if (Number.isInteger(entry.seat)) {
                record.seats.push(entry.seat);
                if (entry.seat === 1 && Number.isInteger(game.round)) {
                    record.lastStart = Math.max(record.lastStart || 0, game.round);
                }
                // Seat as a share of the pod (last seat = 1), so pods of 3 and 4 compare.
                record.seatShares = [
                    ...(record.seatShares || []),
                    (entry.seat - 1) / Math.max(1, game.participants.length - 1),
                ];
            }
            record.seconds += entry.placement === 2 ? 1 : 0;
            record.thirds += entry.placement === 3 ? 1 : 0;
            if (Number.isFinite(entry.score) && game.shape !== '1v1') {
                record.totalVp += entry.score;
                record.vpShare += vpShareOf(entry, game.participants);
            }
        }
    }

    for (const [round, ids] of Object.entries(byes)) {
        for (const id of ids) {
            const record = records.get(id);
            if (!record) continue;
            record.byes += 1;
            // In VP events a bye is a sit-out worth average points, not a won game.
            record.wins += options.scoring === 'vp' ? 0 : 1;
            record.matches += 1;
            record.points += Number(config.bye) || 0;
            record.roundResults[Number(round)] = 'bye';
            // A bye is a 2-0 match win for game points; it adds no opponent, except in
            // pods: three phantom opponents at a 0.20 win rate (TopDeck MTRA 3.1).
            record.gamePoints += 6;
            record.gamesPlayed += 2;
            if (TIEBREAK_FOR[options.scoring] === 'pods') {
                record.phantoms = (record.phantoms || 0) + 3;
            }
        }
    }

    // Rounds a late player missed and the organiser counted as losses: a 0-2 match loss
    // with no opponent.
    for (const [round, ids] of Object.entries(options.losses || {})) {
        for (const id of ids) {
            const record = records.get(id);
            if (!record) continue;
            record.losses += 1;
            record.matches += 1;
            record.points += Number(config.loss) || 0;
            record.roundResults[Number(round)] = 'loss';
            record.gamesPlayed += 2;
        }
    }

    for (const record of records.values()) {
        record.points = round4(record.points);
    }

    return records;
};

// Tiebreakers.
//   mtr:  OMW%, GW%, OGW% (MTR 3.1). MW% = match points / (3 × rounds incl. byes),
//         GW% = game points / (3 × games); 1/3 floor; byes add no opponent.
//   pods: opponents' win rate as points / maximum points (draws count; 0.20 floor), then
//         own win rate (TopDeck). Byes add three phantom opponents at 0.20.
// Values are kept unrounded so exactly tied players stay tied (MTR Appendix C).
//   fab:  cumulative match points (earlier losses hurt more), match-loss % (lower is
//         better, byes excluded), opponents' average MLP (lower), opponents' CMP.
const withTiebreakers = (records, options) => {
    const system = options.tiebreak || TIEBREAK_FOR[options.scoring] || 'mtr';
    const config = configFor(options);
    const list = [...records.values()];

    if (system === 'vp') {
        for (const record of list) {
            record.tiebreak = system;
        }
        return records;
    }

    if (system === 'pods') {
        const perMatch = Math.max(Number(config.win) || 0, 1);
        for (const record of list) {
            record.mwp = record.matches
                ? Math.max(0.2, record.points / (record.matches * perMatch))
                : 0.2;
        }
    } else if (system === 'fab') {
        const lastRound = Math.max(
            1,
            ...list.flatMap((record) => Object.keys(record.roundResults).map(Number))
        );
        const weight = (round) => 2 ** lastRound - 2 ** (round - 1);
        let totalWeight = 0;
        for (let round = 1; round <= lastRound; round += 1) totalWeight += weight(round);
        for (const record of list) {
            let cumulative = 0;
            for (const [round, result] of Object.entries(record.roundResults)) {
                if (result === 'win' || result === 'bye') cumulative += weight(Number(round));
            }
            const played = record.matches - record.byes;
            record.cmp = cumulative / totalWeight;
            record.mlp = played ? record.losses / played : 0;
        }
    } else {
        const perMatch = Math.max(Number(config.win) || 0, 1);
        for (const record of list) {
            record.mwp = record.matches
                ? Math.max(1 / 3, record.points / (record.matches * perMatch))
                : 1 / 3;
            record.gwp = record.gamesPlayed
                ? Math.max(1 / 3, record.gamePoints / (record.gamesPlayed * 3))
                : 1 / 3;
        }
    }

    for (const record of list) {
        const opponents = record.opponents.map((id) => records.get(id)).filter(Boolean);
        const phantoms = system === 'pods' ? record.phantoms || 0 : 0;
        const average = (key) =>
            opponents.length + phantoms
                ? (opponents.reduce((sum, other) => sum + (other[key] ?? 0), 0) + phantoms * 0.2) /
                  (opponents.length + phantoms)
                : 0;
        if (system === 'fab') {
            record.omlp = average('mlp');
            record.ocmp = average('cmp');
        } else {
            record.omwp = average('mwp');
            if (system === 'mtr') record.ogwp = average('gwp');
        }
        record.tiebreak = system;
    }

    return records;
};

// [key, higher is better?] after points.
const TIEBREAK_KEYS = {
    mtr: [
        ['omwp', true],
        ['gwp', true],
        ['ogwp', true],
    ],
    pods: [
        ['omwp', true],
        ['mwp', true],
    ],
    fab: [
        ['cmp', true],
        ['mlp', false],
        ['omlp', false],
        ['ocmp', true],
    ],
    vp: [
        ['totalVp', true],
        ['vpShare', true],
        ['seconds', true],
        ['thirds', true],
    ],
};

const comparator = (system) => (a, b) => {
    if (Math.abs(b.points - a.points) > EPSILON) return b.points - a.points;
    for (const [key, higherIsBetter] of TIEBREAK_KEYS[system]) {
        const diff = (b[key] ?? 0) - (a[key] ?? 0);
        if (Math.abs(diff) > EPSILON) return higherIsBetter ? diff : -diff;
    }
    return 0;
};

// Standings with ranks; players share a rank only when every tiebreaker is equal.
const computeTournamentStandings = (entrants, games, options) => {
    const system = options.tiebreak || TIEBREAK_FOR[options.scoring] || 'mtr';
    const records = withTiebreakers(buildRecords(entrants, games, options), options);
    const compare = comparator(system);
    const rows = [...records.values()].sort((a, b) => compare(a, b) || a.playerId - b.playerId);
    let rank = 0;
    rows.forEach((row, index) => {
        if (index === 0 || compare(rows[index - 1], row) !== 0) {
            rank = index + 1;
        }
        row.rank = rank;
    });
    return rows;
};

const playedCount = (record, otherId) =>
    record.opponents.reduce((count, id) => count + (id === otherId ? 1 : 0), 0);

// Swiss pairing for 1v1 (MTR / EventLink practice). Players are ordered by points (random
// order inside a point group) and paired to keep everyone with the closest possible
// score: the search minimises, in order, rematches and then the squared point gap of
// each pairing, so a pair-down is only made when a point group can't pair inside itself.
// With an odd count the bye goes to the lowest-ranked player who hasn't had one; the
// bye search only moves up the standings when that player can't get a rematch-free
// pairing. Branch-and-bound with a node budget keeps every round fast; past the budget
// the best pairing found so far is used. Returns { tables: [[a, b], ...], byes, rematches }.
const SWISS_BUDGET = 60000;
// Total work across all bye candidates; past it the best pairing found so far is used.
const SWISS_TOTAL_BUDGET = 240000;

const pairSwiss = (records, { round, seed }) => {
    const random = rng(seed * 31 + round);
    const active = [...records.values()].filter((record) => !record.dropped);
    const groups = new Map();
    for (const record of active) {
        groups.set(record.points, [...(groups.get(record.points) || []), record]);
    }
    const ordered = [...groups.keys()]
        .sort((a, b) => b - a)
        .flatMap((points) => shuffle(groups.get(points), random));
    // Points are in match-point units; normalise gaps so one win = 1.
    const unit = Math.max(1, ...active.map((record) => record.points)) > 0 ? 3 : 1;
    const gap = (a, b) => ((a.points - b.points) / unit) ** 2;
    const met = (a, b) => playedCount(a, b.playerId) > 0;

    let spent = 0;
    // Best pairing of `list`: [rematches, gapCost, tables] or null when over budget.
    const best = (list) => {
        let nodes = 0;
        const limit = Math.min(SWISS_BUDGET, Math.max(2000, SWISS_TOTAL_BUDGET - spent));
        let bestCost = null;
        let bestTables = null;
        const better = (rematches, cost) =>
            !bestCost ||
            rematches < bestCost[0] ||
            (rematches === bestCost[0] && cost < bestCost[1] - EPSILON);
        const search = (remaining, rematches, cost, tables) => {
            nodes += 1;
            if (nodes > limit) return;
            if (bestCost && !better(rematches, cost)) return;
            if (!remaining.length) {
                bestCost = [rematches, cost];
                bestTables = tables;
                return;
            }
            const [first, ...rest] = remaining;
            // Closest scores first, players not yet met before rematches.
            const options = rest
                .map((other, index) => ({ other, index }))
                .sort(
                    (x, y) =>
                        Number(met(first, x.other)) - Number(met(first, y.other)) ||
                        gap(first, x.other) - gap(first, y.other) ||
                        x.index - y.index
                );
            for (const { other, index } of options) {
                search(
                    rest.filter((_, position) => position !== index),
                    rematches + Number(met(first, other)),
                    cost + gap(first, other),
                    [...tables, [first.playerId, other.playerId]]
                );
                if (nodes > limit) return;
            }
        };
        search(list, 0, 0, []);
        spent += nodes;
        return bestTables
            ? { rematches: bestCost[0], cost: bestCost[1], tables: bestTables }
            : null;
    };

    // Players with almost no opponents left to meet are paired first, so the search
    // doesn't strand them at the bottom (the solutions are the same, it just finds them
    // sooner); everyone else keeps standings order.
    const constrained = (list) => {
        const unmet = (record) =>
            list.filter((other) => other !== record && !met(record, other)).length;
        const critical = list.filter((record) => unmet(record) <= 2);
        return [...critical, ...list.filter((record) => !critical.includes(record))];
    };

    let result;
    if (ordered.length % 2 === 0) {
        result = { ...best(constrained(ordered)), byes: [] };
    } else {
        // Bye candidates from the bottom: those without a bye first (MTR: lowest-ranked
        // player who hasn't had one). The first candidate whose pairing has no rematch
        // wins; otherwise the candidate with the fewest rematches.
        const fromBottom = [...ordered].reverse();
        const fresh = fromBottom.filter((record) => !record.byes);
        let chosen = null;
        for (const pick of fresh.length ? fresh : fromBottom) {
            if (chosen && spent >= SWISS_TOTAL_BUDGET) break;
            const paired = best(constrained(ordered.filter((record) => record !== pick)));
            if (!paired) continue;
            if (!chosen || paired.rematches < chosen.rematches) {
                chosen = { ...paired, byes: [pick.playerId] };
            }
            if (paired.rematches === 0) break;
        }
        result = chosen || { tables: [], byes: [], rematches: 0 };
    }

    // Table 1 is the top table: tables in standings order of their higher-ranked player.
    const position = new Map(ordered.map((record, index) => [record.playerId, index]));
    const tables = (result.tables || [])
        .map((table) => [...table].sort((a, b) => position.get(a) - position.get(b)))
        .sort((a, b) => position.get(a[0]) - position.get(b[0]));
    return {
        tables,
        byes: result.byes,
        rematches: tables.filter(([a, b]) => playedCount(records.get(a), b) > 0).length,
    };
};

// Commander pods (TopDeck pairing guidelines): as many pods of 4 as possible, at most
// one pod of 3; the remaining one or two players get a bye. 9 → 4+4 + 1 bye,
// 10 → 4+4 + 2 byes, 11 → 4+4+3.
const commanderPods = (count) => {
    if (count < 3) return { sizes: [], byes: count };
    const fours = Math.floor(count / 4);
    const left = count % 4;
    if (left === 0) return { sizes: Array(fours).fill(4), byes: 0 };
    if (left === 3) return { sizes: [...Array(fours).fill(4), 3], byes: 0 };
    return { sizes: Array(fours).fill(4), byes: left };
};

// Pod sizes without byes (casual board game tables): as many pods of 4 as possible, the
// rest pods of 3 (never 1 or 2). 6 → 3+3, 7 → 4+3, 9 → 3+3+3. Five players make a pod of 5.
const podSizes = (count) => {
    if (count < 3) return count ? [count] : [];
    if (count === 5) return [5];
    const sizes = [];
    let left = count;
    while (left % 4 !== 0) {
        sizes.push(3);
        left -= 3;
    }
    for (; left > 0; left -= 4) sizes.unshift(4);
    return sizes;
};

// Table sizes for board game tables: as even as possible, never more than `size` nor
// fewer than `min` players (19 players at TI4 tables of 6 → 5+5+5+4). `fixed` tables
// (Uprising 3v3) must be exactly `size`; the players left over get a bye.
const tableSizes = (count, { size = 4, min = 3, fixed = false } = {}) => {
    if (fixed) {
        return Array.from({ length: Math.floor(count / size) }, () => size);
    }
    if (size === 4 && min === 3) return podSizes(count);
    if (count < min) return count ? [count] : [];
    const tables = Math.ceil(count / size);
    const base = Math.floor(count / tables);
    const extra = count % tables;
    const sizes = Array.from({ length: tables }, (_, index) => base + (index < extra ? 1 : 0));
    return sizes.every((entry) => entry >= min) ? sizes : podSizes(count);
};

// Points-paired pods. Round 1 is random; later rounds sort by points and tiebreakers and
// fill pods from the top. Players are then swapped between any two pods (not only
// neighbours) when that lowers the number of repeat opponent pairs, preferring swaps
// between players on equal points so pods stay points-grouped.
// Commander pods (`byes`): the lowest-ranked players without a bye sit out when the
// count leaves one or two over. Seat 1 starts the game: within each pod, whoever has
// started least often (then sat in later seats on average) gets the earlier seat.
// Board game `table`s use their own table size and never give byes unless `fixed`.
const pairPods = (records, { round, seed, table, byes: withByes = false, win = 5 }) => {
    const random = rng(seed * 17 + round);
    const active = [...records.values()].filter((record) => !record.dropped);
    const standing = (a, b) =>
        b.points - a.points || (b.omwp ?? 0) - (a.omwp ?? 0) || (b.mwp ?? 0) - (a.mwp ?? 0);
    let ordered = round <= 1 ? shuffle(active, random) : shuffle(active, random).sort(standing);

    // Byes first (Commander): lowest-ranked players who haven't had one.
    const sitOut = [];
    let sizes;
    if (table) {
        sizes = tableSizes(ordered.length, table);
    } else if (withByes) {
        const plan = commanderPods(ordered.length);
        sizes = plan.sizes;
        const candidates = [...ordered].reverse();
        const fresh = candidates.filter((record) => !record.byes);
        for (const record of [...fresh, ...candidates.filter((entry) => entry.byes)]) {
            if (sitOut.length >= plan.byes) break;
            if (!sitOut.includes(record)) sitOut.push(record);
        }
        ordered = ordered.filter((record) => !sitOut.includes(record));
    } else {
        sizes = podSizes(ordered.length);
    }

    const pods = [];
    let cursor = 0;
    for (const size of sizes) {
        pods.push(ordered.slice(cursor, cursor + size));
        cursor += size;
    }

    const repeats = (pod) => {
        let total = 0;
        for (let i = 0; i < pod.length; i += 1) {
            for (let j = i + 1; j < pod.length; j += 1) {
                total += playedCount(pod[i], pod[j].playerId);
            }
        }
        return total;
    };

    // Repeat opponents are reduced by swapping players between pods, but a player may only
    // move to a pod whose points range (as first filled from the standings) is within one
    // win of their own points, so swaps can't chain a leader down into the bottom pods
    // (TopDeck: unique opponents first, then match points). Among allowed swaps, fewer
    // repeat pairs win; ties go to the smaller point spread.
    const oneWin = Math.max(...active.map((record) => record.points), 0) > 0 ? win : 0;
    const bands = pods.map((pod) => ({
        high: Math.max(...pod.map((record) => record.points)),
        low: Math.min(...pod.map((record) => record.points)),
    }));
    const fits = (record, index) =>
        record.points <= bands[index].high + oneWin + EPSILON &&
        record.points >= bands[index].low - oneWin - EPSILON;
    const spreadOf = (pod) =>
        pod.length
            ? Math.max(...pod.map((record) => record.points)) -
              Math.min(...pod.map((record) => record.points))
            : 0;
    if (round > 1) {
        for (let pass = 0; pass < 8; pass += 1) {
            let improved = false;
            for (let x = 0; x < pods.length; x += 1) {
                for (let y = x + 1; y < pods.length; y += 1) {
                    const a = pods[x];
                    const b = pods[y];
                    for (let i = 0; i < a.length; i += 1) {
                        for (let j = 0; j < b.length; j += 1) {
                            if (!fits(a[i], y) || !fits(b[j], x)) continue;
                            const before = repeats(a) + repeats(b);
                            const spreadBefore = spreadOf(a) + spreadOf(b);
                            [a[i], b[j]] = [b[j], a[i]];
                            const after = repeats(a) + repeats(b);
                            const spreadAfter = spreadOf(a) + spreadOf(b);
                            // Neither pod may get wider than it started or than one win.
                            const widened =
                                spreadOf(a) >
                                    Math.max(bands[x].high - bands[x].low, oneWin) + EPSILON ||
                                spreadOf(b) >
                                    Math.max(bands[y].high - bands[y].low, oneWin) + EPSILON;
                            if (
                                !widened &&
                                (after < before ||
                                    (after === before && spreadAfter < spreadBefore - EPSILON))
                            ) {
                                improved = true;
                            } else {
                                [a[i], b[j]] = [b[j], a[i]];
                            }
                        }
                    }
                }
            }
            if (!improved) break;
        }
    }

    // Seat order: fewest starts first, then latest average seat (seat / pod size), random.
    const starts = (record) => record.seats.filter((seat) => seat === 1).length;
    // Round of the player's last start (0 = never): a recent starter waits.
    const lastStart = (record) => record.lastStart || 0;
    const lateness = (record) =>
        record.seatShares?.length
            ? record.seatShares.reduce((sum, share) => sum + share, 0) / record.seatShares.length
            : 0.5;
    const seatsFor = (pod) =>
        shuffle(pod, random)
            .sort(
                (a, b) =>
                    starts(a) - starts(b) ||
                    lastStart(a) - lastStart(b) ||
                    lateness(b) - lateness(a)
            )
            .map((record) => record.playerId);
    const tables = pods.map(seatsFor);

    const seated = new Set(tables.flat());
    const minimum = table?.fixed ? table.size : 2;
    let pairCount = 0;
    for (const pod of pods) pairCount += repeats(pod);
    return {
        tables: tables.filter((pod) => pod.length >= minimum),
        byes: [
            ...sitOut.map((record) => record.playerId),
            ...tables.filter((pod) => pod.length < minimum).flat(),
            ...ordered
                .filter((record) => !seated.has(record.playerId))
                .map((record) => record.playerId),
        ],
        rematches: pairCount,
    };
};

// Booster draft pods (MTR 7.6: players only play others in their pod). Pods are as even
// as possible, up to 8 seats (17 → 6+6+5; 9 → 9 would be too big, so 5+4). Seats are
// numbered clockwise from 1. Returns [[playerId in seat order], ...].
const draftPods = (playerIds, { seed = 1, size = 8 } = {}) => {
    const random = rng(seed * 13 + 7);
    const shuffled = shuffle(playerIds, random);
    if (shuffled.length <= size) return shuffled.length ? [shuffled] : [];
    const count = Math.ceil(shuffled.length / size);
    const base = Math.floor(shuffled.length / count);
    const extra = shuffled.length % count;
    const pods = [];
    let cursor = 0;
    for (let index = 0; index < count; index += 1) {
        const podSize = base + (index < extra ? 1 : 0);
        pods.push(shuffled.slice(cursor, cursor + podSize));
        cursor += podSize;
    }
    return pods;
};

// Round 1 of a draft: everyone plays the player across the table (EventLink convention;
// seat 1 vs 5, 2 vs 6... in a pod of 8). An odd pod gives the last seat the bye.
const draftFirstRound = (pod) => {
    const half = Math.floor(pod.length / 2);
    const tables = [];
    for (let index = 0; index < half; index += 1) {
        tables.push([pod[index], pod[index + half]]);
    }
    return { tables, byes: pod.length % 2 ? [pod[pod.length - 1]] : [] };
};

// Draft playoff (MTR 10.4): the top 8 sit in standings order and play across the table,
// 1v5, 2v6, 3v7, 4v8. Tables are listed so the winners meet 1/5 v 3/7 and 2/6 v 4/8,
// keeping seeds 1 and 2 apart until the final.
const draftPlayoff = (seeds) =>
    seeds.length === 8
        ? [
              [seeds[0], seeds[4]],
              [seeds[2], seeds[6]],
              [seeds[1], seeds[5]],
              [seeds[3], seeds[7]],
          ]
        : [];

// Single-elimination 1v1 cut: 1v8, 4v5, 2v7, 3v6 (top 8); 1v4, 2v3 (top 4).
const cutPairings = (seeds) => {
    if (seeds.length === 2) return [[seeds[0], seeds[1]]];
    if (seeds.length === 4) {
        return [
            [seeds[0], seeds[3]],
            [seeds[1], seeds[2]],
        ];
    }
    if (seeds.length === 8) {
        return [
            [seeds[0], seeds[7]],
            [seeds[3], seeds[4]],
            [seeds[1], seeds[6]],
            [seeds[2], seeds[5]],
        ];
    }
    return [];
};

// Commander cut pods (TopDeck Multiplayer Tournament Addendum), seated in seed order so
// the highest seed starts. Top 4: one final pod. Top 10: seeds 1 and 2 wait in the final;
// semifinal pods 3-6-7-10 and 4-5-8-9. Top 16: pods 1-8-9-16, 2-7-10-15, 3-6-11-14,
// 4-5-12-13; the four winners play the final.
const podCutTables = (seeds) => {
    const seed = (n) => seeds[n - 1];
    if (seeds.length === 16) {
        return [
            [seed(1), seed(8), seed(9), seed(16)],
            [seed(2), seed(7), seed(10), seed(15)],
            [seed(3), seed(6), seed(11), seed(14)],
            [seed(4), seed(5), seed(12), seed(13)],
        ];
    }
    if (seeds.length === 10) {
        return [
            [seed(3), seed(6), seed(7), seed(10)],
            [seed(4), seed(5), seed(8), seed(9)],
        ];
    }
    if (seeds.length === 4) {
        return [seeds.slice(0, 4)];
    }
    return [];
};

// Players who skip the first cut round (top 10: seeds 1 and 2).
const podCutWaiting = (seeds) => (seeds.length === 10 ? seeds.slice(0, 2) : []);

// Winners of a cut round's tables in bracket order, or null while a table is unfinished.
// A board game table that ends in a shared first place (Catan allows it) sends on the
// tied player with the most victory points, then the higher seed.
// `seeds` (Swiss order) settles a drawn pod: the highest-ranked player advances (MTRA 2.1).
const cutWinners = (tables, games, seeds = []) => {
    const winners = [];
    for (const table of tables) {
        const game = games.find((entry) =>
            table.every((id) =>
                entry.participants.some((participant) => participant.playerId === id)
            )
        );
        if (game?.status && game.status !== 'completed') return null;
        const rank = (id) => {
            const index = seeds.indexOf(id);
            return index < 0 ? table.indexOf(id) + 1000 : index;
        };
        // A drawn Commander pod (everyone 'draw', no placements): highest seed advances.
        if (
            game &&
            game.shape !== '1v1' &&
            game.participants.every((entry) => entry.result === 'draw') &&
            game.participants.every((entry) => !entry.placement || entry.placement === 1)
        ) {
            winners.push([...table].sort((a, b) => rank(a) - rank(b))[0]);
            continue;
        }
        const firsts = (game?.participants || [])
            .filter(
                (entry) =>
                    entry.result === 'win' ||
                    (game.shape !== '1v1' && entry.result === 'draw' && entry.placement === 1)
            )
            .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || rank(a.playerId) - rank(b.playerId));
        if (!firsts.length) return null;
        winners.push(firsts[0].playerId);
    }
    return winners;
};

// Board game finals: one table of the top players, or serpentine semifinal tables when
// the cut is larger than a table (CATAN rules: 1-8-9-16, 2-7-10-15…).
const finalTables = (seeds, table) => {
    const size = table?.size || 4;
    if (seeds.length <= size) {
        return [seeds];
    }
    const count = Math.ceil(seeds.length / size);
    const tables = Array.from({ length: count }, () => []);
    seeds.forEach((seed, index) => {
        const lap = Math.floor(index / count);
        const position = index % count;
        tables[lap % 2 ? count - 1 - position : position].push(seed);
    });
    return tables;
};

// Seed-number shape of a top cut, for the bracket chart: rounds of tables whose slots are
// a seed ({ seed }) or the winner of a table in the previous round ({ from }). `waiting`
// seeds skip the first round (Commander top 10: seeds 1 and 2).
const bracketTemplate = ({ structure, cut, table }) => {
    if (!cut) return [];
    const seeds = Array.from({ length: cut }, (_, index) => index + 1);
    const multiplayer = structure === 'pods' || structure === 'tables';
    const first =
        structure === 'pods'
            ? podCutTables(seeds)
            : structure === 'tables'
              ? finalTables(seeds, table)
              : structure === 'draft' && cut === 8
                ? draftPlayoff(seeds)
                : cutPairings(seeds);
    if (!first.length) return [];
    const rounds = [
        {
            tables: first.map((list) => list.map((seed) => ({ seed }))),
            waiting: (structure === 'pods' ? podCutWaiting(seeds) : []).map((seed) => ({ seed })),
        },
    ];
    while (rounds.at(-1).tables.length > 1) {
        const previous = rounds.at(-1);
        const winners = previous.tables.map((_, index) => ({ from: index }));
        rounds.push({
            tables: multiplayer
                ? [[...previous.waiting, ...winners]]
                : winners.reduce(
                      (list, slot, index) =>
                          index % 2 ? list : [...list, [slot, winners[index + 1]]],
                      []
                  ),
            waiting: [],
        });
    }
    return rounds;
};

module.exports = {
    SCORING,
    configFor,
    recommendedRounds,
    recommendedCut,
    recommendedPodRounds,
    recommendedPodCut,
    podSizes,
    commanderPods,
    tableSizes,
    CUT_SIZES,
    cutSizeFor,
    podCutWaiting,
    draftPods,
    draftFirstRound,
    draftPlayoff,
    buildRecords,
    withTiebreakers,
    computeTournamentStandings,
    pairSwiss,
    pairPods,
    cutPairings,
    podCutTables,
    cutWinners,
    finalTables,
    bracketTemplate,
    rng,
};

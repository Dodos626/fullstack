// Tournament structures, as pure functions so they can be tested without a database.
//   swiss  - 1v1 Swiss rounds (Magic Tournament Rules / Flesh and Blood) with an
//            optional single-elimination top cut
//   pods   - multiplayer Commander pods paired by points, optional top-cut pods
//   manual - tables are entered by hand (the original behaviour)
//
// Input games are plain completed tournament games:
//   { id, round, shape, participants: [{ playerId, placement, result, score, seat }] }
// For 1v1 matches `score` is games won in the match (2 and 1). Without scores a match
// win counts as 2-0 and a draw as 1-1.

const STRUCTURES = ['swiss', 'pods', 'manual'];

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

// Commander pods (cEDH UK / TopDeck practice).
const recommendedPodRounds = (players) =>
    players <= 15 ? 2 : players <= 32 ? 3 : players <= 64 ? 4 : 5;

const recommendedPodCut = (players) => (players < 8 ? 0 : players < 32 ? 4 : 16);

// Scoring presets.
//   mtr:       match win 3 / draw 1 / loss 0; a bye is a 2-0 win (MTR Appendix C)
//   fab:       win 1 / draw 0 / loss 0; a bye is a win (FaB tournament rules)
//   cedh:      win 5 / draw 1 to everyone in the pod / loss 0; a bye is a win
//   placement: casual pods, points by finishing place (4/3/2/1)
const SCORING = {
    mtr: { win: 3, draw: 1, loss: 0, bye: 3 },
    fab: { win: 1, draw: 0, loss: 0, bye: 1 },
    cedh: { win: 5, draw: 1, loss: 0, bye: 5 },
    placement: { win: 4, draw: 1, loss: 0, bye: 4, placement: [4, 3, 2, 1, 0] },
};

const TIEBREAK_FOR = { mtr: 'mtr', fab: 'fab', cedh: 'pods', placement: 'pods' };

const round4 = (value) => Math.round(value * 10000) / 10000;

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
const gamePointsFor = (entry, opponent) => {
    const own = Number.isFinite(entry.score) ? entry.score : null;
    const other = Number.isFinite(opponent?.score) ? opponent.score : null;
    if (own !== null && other !== null) {
        return [own * 3, own + other];
    }
    if (entry.result === 'win') return [6, 2];
    if (entry.result === 'loss') return [0, 2];
    return [3, 2];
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
                const tied = entries.filter((other) => other.placement === entry.placement).length;
                const covered = config.placement.slice(
                    entry.placement - 1,
                    entry.placement - 1 + tied
                );
                record.points += covered.reduce((sum, value) => sum + Number(value || 0), 0) / tied;
            } else {
                record.points += Number(config[entry.result]) || 0;
            }

            if (game.shape === '1v1' && others.length === 1) {
                const [points, played] = gamePointsFor(entry, others[0]);
                record.gamePoints += points;
                record.gamesPlayed += played;
            }
            if (Number.isInteger(entry.seat)) {
                record.seats.push(entry.seat);
            }
        }
    }

    for (const [round, ids] of Object.entries(byes)) {
        for (const id of ids) {
            const record = records.get(id);
            if (!record) continue;
            record.byes += 1;
            record.wins += 1;
            record.matches += 1;
            record.points += Number(config.bye) || 0;
            record.roundResults[Number(round)] = 'bye';
            // A bye is a 2-0 match win for game points; it adds no opponent.
            record.gamePoints += 6;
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
//   pods: opponents' win % (wins / matches, 0.20 floor), then own win %.
//   fab:  cumulative match points (earlier losses hurt more), match-loss % (lower is
//         better, byes excluded), opponents' average MLP (lower), opponents' CMP.
const withTiebreakers = (records, options) => {
    const system = options.tiebreak || TIEBREAK_FOR[options.scoring] || 'mtr';
    const config = configFor(options);
    const list = [...records.values()];

    if (system === 'pods') {
        for (const record of list) {
            record.mwp = round4(record.matches ? Math.max(0.2, record.wins / record.matches) : 0.2);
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
            record.cmp = round4(cumulative / totalWeight);
            record.mlp = round4(played ? record.losses / played : 0);
        }
    } else {
        const perMatch = Math.max(Number(config.win) || 0, 1);
        for (const record of list) {
            record.mwp = round4(
                record.matches
                    ? Math.max(1 / 3, record.points / (record.matches * perMatch))
                    : 1 / 3
            );
            record.gwp = round4(
                record.gamesPlayed
                    ? Math.max(1 / 3, record.gamePoints / (record.gamesPlayed * 3))
                    : 1 / 3
            );
        }
    }

    for (const record of list) {
        const opponents = record.opponents.map((id) => records.get(id)).filter(Boolean);
        const average = (key) =>
            opponents.length
                ? round4(
                      opponents.reduce((sum, other) => sum + (other[key] ?? 0), 0) /
                          opponents.length
                  )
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
};

const comparator = (system) => (a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    for (const [key, higherIsBetter] of TIEBREAK_KEYS[system]) {
        const diff = (b[key] ?? 0) - (a[key] ?? 0);
        if (diff) return higherIsBetter ? diff : -diff;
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

// Swiss pairing for 1v1. Players are ordered by points (random order inside a point
// group), then paired top-down with backtracking: each player takes the nearest
// player below them they have not met, pairing down when a group is odd. With an odd
// count the bye is part of the search: the lowest-ranked player without a bye whose
// removal still leaves a rematch-free pairing. Rematches only when nothing else works.
// Returns { tables: [[a, b], ...], byes: [id], rematches }.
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

    let budget = 0;
    const solve = (remaining, allowRematch) => {
        if (!remaining.length) return [];
        budget -= 1;
        if (budget < 0) return null;
        const [first, ...rest] = remaining;
        for (let index = 0; index < rest.length; index += 1) {
            const other = rest[index];
            if (!allowRematch && playedCount(first, other.playerId) > 0) continue;
            const tail = solve(
                rest.filter((_, position) => position !== index),
                allowRematch
            );
            if (tail) return [[first.playerId, other.playerId], ...tail];
        }
        return null;
    };

    const attempt = (allowRematch) => {
        if (ordered.length % 2 === 0) {
            budget = 200000;
            const tables = solve(ordered, allowRematch);
            return tables && { tables, byes: [] };
        }
        const fromBottom = [...ordered].reverse();
        const fresh = fromBottom.filter((record) => !record.byes);
        for (const pick of fresh.length ? fresh : fromBottom) {
            budget = 200000;
            const tables = solve(
                ordered.filter((record) => record !== pick),
                allowRematch
            );
            if (tables) return { tables, byes: [pick.playerId] };
        }
        return null;
    };

    const result = attempt(false) || attempt(true) || { tables: [], byes: [] };
    result.rematches = result.tables.filter(([a, b]) => playedCount(records.get(a), b) > 0).length;
    return result;
};

// Pod sizes: as many pods of 4 as possible, the rest pods of 3 (never 1 or 2).
// 6 → 3+3, 7 → 4+3, 9 → 3+3+3, 10 → 4+3+3, 11 → 4+4+3. Five players make one pod of 5.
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

// Points-paired pods for multiplayer Commander. Round 1 is random; later rounds sort
// by points and tiebreakers, fill pods from the top (pods of 3 at the bottom), then
// swap players between neighbouring pods when that reduces repeat opponents. Seats are
// random, except that players who have often sat late are moved earlier.
const pairPods = (records, { round, seed }) => {
    const random = rng(seed * 17 + round);
    const active = [...records.values()].filter((record) => !record.dropped);
    const ordered =
        round <= 1
            ? shuffle(active, random)
            : shuffle(active, random).sort(
                  (a, b) => b.points - a.points || (b.omwp ?? 0) - (a.omwp ?? 0)
              );
    const pods = [];
    let cursor = 0;
    for (const size of podSizes(ordered.length)) {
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

    if (round > 1) {
        for (let pass = 0; pass < 6; pass += 1) {
            let improved = false;
            for (let index = 0; index + 1 < pods.length; index += 1) {
                const a = pods[index];
                const b = pods[index + 1];
                for (let i = 0; i < a.length; i += 1) {
                    for (let j = 0; j < b.length; j += 1) {
                        const before = repeats(a) + repeats(b);
                        [a[i], b[j]] = [b[j], a[i]];
                        if (repeats(a) + repeats(b) < before) {
                            improved = true;
                        } else {
                            [a[i], b[j]] = [b[j], a[i]];
                        }
                    }
                }
            }
            if (!improved) break;
        }
    }

    const averageSeat = (record) =>
        record.seats.length
            ? record.seats.reduce((sum, seat) => sum + seat, 0) / record.seats.length
            : 2.5;
    const tables = pods.map((pod) =>
        shuffle(pod, random)
            .sort((a, b) => averageSeat(b) - averageSeat(a))
            .map((record) => record.playerId)
    );

    return {
        tables: tables.filter((pod) => pod.length >= 2),
        byes: tables.filter((pod) => pod.length < 2).flat(),
        rematches: pods.reduce((sum, pod) => sum + (repeats(pod) ? 1 : 0), 0),
    };
};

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

// Commander cut pods (cEDH UK seeding). Top 4: one final pod. Top 16: four semifinal
// pods 1-8-9-16, 2-7-10-15, 3-6-11-14, 4-5-12-13; the winners play a final pod.
// Seats follow seed order (the highest seed goes first).
const podCutTables = (seeds) => {
    if (seeds.length === 16) {
        const seed = (n) => seeds[n - 1];
        return [
            [seed(1), seed(8), seed(9), seed(16)],
            [seed(2), seed(7), seed(10), seed(15)],
            [seed(3), seed(6), seed(11), seed(14)],
            [seed(4), seed(5), seed(12), seed(13)],
        ];
    }
    return [seeds.slice(0, 4)];
};

// Winners of a cut round's tables in bracket order, or null while a table is unfinished.
const cutWinners = (tables, games) => {
    const winners = [];
    for (const table of tables) {
        const game = games.find((entry) =>
            table.every((id) =>
                entry.participants.some((participant) => participant.playerId === id)
            )
        );
        const winner = game?.participants.find((entry) => entry.result === 'win');
        if (!winner) return null;
        winners.push(winner.playerId);
    }
    return winners;
};

module.exports = {
    STRUCTURES,
    SCORING,
    TIEBREAK_FOR,
    recommendedRounds,
    recommendedCut,
    recommendedPodRounds,
    recommendedPodCut,
    podSizes,
    buildRecords,
    withTiebreakers,
    computeTournamentStandings,
    pairSwiss,
    pairPods,
    cutPairings,
    podCutTables,
    cutWinners,
    rng,
};

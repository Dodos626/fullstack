const test = require('node:test');
const assert = require('node:assert/strict');
const {
    roundRobinSchedule,
    roundRobinStandings,
    bracketSize,
    seedOrder,
    eliminationTemplate,
    resolveBracket,
    seatOrder,
    bracketPlacements,
} = require('../modules/scoreboard/scoreboard.brackets');
const { rng } = require('../modules/scoreboard/scoreboard.tournament');

const ids = (n) => Array.from({ length: n }, (_, index) => index + 1);
const pairKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

test('a round robin pairs every two players exactly once', () => {
    for (let n = 2; n <= 20; n += 1) {
        const schedule = roundRobinSchedule(ids(n), { seed: n });
        assert.equal(schedule.length, n % 2 ? n : n - 1, `rounds for ${n}`);
        const met = new Map();
        for (const round of schedule) {
            const seen = [...round.tables.flat(), ...round.rest];
            assert.equal(new Set(seen).size, n, `everyone once per round (${n})`);
            assert.equal(round.rest.length, n % 2, `one sits out when odd (${n})`);
            for (const [a, b] of round.tables) {
                met.set(pairKey(a, b), (met.get(pairKey(a, b)) || 0) + 1);
            }
        }
        assert.equal(met.size, (n * (n - 1)) / 2, `all pairs (${n})`);
        assert.ok(
            [...met.values()].every((count) => count === 1),
            `no rematch (${n})`
        );
        if (n % 2) {
            const rested = schedule.flatMap((round) => round.rest);
            assert.equal(new Set(rested).size, n, `each player sits out once (${n})`);
        }
    }
});

test('round robin colours alternate: never first three times in a row', () => {
    for (const n of [4, 5, 8, 9, 12, 16]) {
        const sides = new Map();
        for (const round of roundRobinSchedule(ids(n), { seed: 3 })) {
            for (const [a, b] of round.tables) {
                sides.set(a, `${sides.get(a) || ''}F`);
                sides.set(b, `${sides.get(b) || ''}S`);
            }
        }
        for (const [player, list] of sides) {
            assert.ok(!/FFF|SSS/.test(list), `player ${player} of ${n}: ${list}`);
            const first = [...list].filter((side) => side === 'F').length;
            assert.ok(Math.abs(first * 2 - list.length) <= 1, `balanced ${player}: ${list}`);
        }
    }
});

const result = (a, b, winner, games) => ({
    shape: '1v1',
    status: 'completed',
    meta: games ? { games } : {},
    participants: [
        { playerId: a, result: winner === a ? 'win' : winner ? 'loss' : 'draw' },
        { playerId: b, result: winner === b ? 'win' : winner ? 'loss' : 'draw' },
    ],
});

test('round robin standings: head to head breaks a tie before game win %', () => {
    // 1 beats 2, 2 beats 3, 3 beats 1; 4 loses to all. 1, 2 and 3 tie on 3+3 = 6 points
    // with a circular head to head, so GW% decides; 1 and 2 also beat 4.
    const games = [
        result(1, 2, 1, ['a', 'b', 'a']),
        result(2, 3, 2, ['a', 'a']),
        result(3, 1, 3, ['a', 'a']),
        result(1, 4, 1, ['a', 'a']),
        result(2, 4, 2, ['a', 'a']),
        result(3, 4, 4, ['b', 'b']),
    ];
    const rows = roundRobinStandings(
        ids(4).map((playerId) => ({ playerId })),
        games.map((game, index) => ({ ...game, id: index + 1, round: index + 1 })),
        { scoring: 'mtr' }
    );
    // 1 and 2 have 6 points, 3 and 4 have 3. 1 beat 2; 4 beat 3.
    assert.deepEqual(
        rows.map((row) => row.playerId),
        [1, 2, 4, 3]
    );
    assert.equal(rows[0].h2h, 3);
    assert.equal(rows[1].h2h, 0);
});

test('round robin head to head only counts when all tied players have met', () => {
    const games = [result(1, 3, 1, ['a', 'a']), result(2, 4, 2, ['a', 'b', 'a'])];
    const rows = roundRobinStandings(
        ids(4).map((playerId) => ({ playerId })),
        games.map((game, index) => ({ ...game, id: index + 1, round: 1 })),
        { scoring: 'mtr' }
    );
    assert.equal(rows[0].h2h, null);
    // GW%: 1 won 2-0, 2 won 2-1.
    assert.deepEqual(
        rows.slice(0, 2).map((row) => row.playerId),
        [1, 2]
    );
});

test('seed order keeps seeds 1 and 2 apart and pairs n with size + 1 - n', () => {
    assert.deepEqual(seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
    for (const size of [2, 4, 8, 16, 32, 64]) {
        const order = seedOrder(size);
        assert.equal(new Set(order).size, size);
        for (let index = 0; index < size; index += 2) {
            assert.equal(order[index] + order[index + 1], size + 1);
        }
        assert.ok(order.indexOf(2) >= size / 2);
    }
});

// Plays a bracket to the end with random winners; returns everything it saw.
const playOut = (type, n, { seed = 1, thirdPlace = false, reset = true, upsetFinal } = {}) => {
    const random = rng(seed);
    const size = bracketSize(n);
    const seeds = Array.from({ length: size }, (_, index) => (index < n ? index + 1 : null));
    const template = eliminationTemplate({ type, size, thirdPlace, reset });
    const assigned = new Map();
    const games = [];
    let round = 0;
    let state = resolveBracket(template, { seeds, assigned, games });
    const tables = [];
    while (state.ready.length) {
        round += 1;
        // As the app pairs: matches wait for their bracket round (byes don't jump ahead).
        const due = state.ready.filter((matchId) => state.results.get(matchId).depth <= round);
        assert.ok(due.length, `something to play in round ${round}`);
        for (const matchId of due) {
            const match = state.results.get(matchId);
            const [a, b] = seatOrder(match, seeds);
            assigned.set(matchId, round);
            let winner = random() < 0.5 ? a : b;
            if (matchId === 'GF' && upsetFinal !== undefined) {
                winner = upsetFinal ? match.players[1] : match.players[0];
            }
            games.push({ id: games.length + 1, round, ...result(a, b, winner) });
            tables.push({ matchId, round, a, b, winner });
        }
        state = resolveBracket(template, { seeds, assigned, games });
        assert.ok(round < 200);
    }
    return { template, state, tables, seeds, rounds: round };
};

test('bracket sizes from 2 to 64 players, byes to the top seeds', () => {
    for (let n = 2; n <= 64; n += 1) {
        const size = bracketSize(n);
        assert.ok(size >= n && size / 2 < n);
        const template = eliminationTemplate({ type: 'elimination', size });
        const state = resolveBracket(template, {
            seeds: Array.from({ length: size }, (_, index) => (index < n ? index + 1 : null)),
        });
        const byes = [...state.results.values()].filter((match) => match.status === 'auto');
        assert.equal(byes.length, size - n, `${n} players`);
        // The byes go to seeds 1..(size - n).
        assert.deepEqual(
            byes.map((match) => match.winner).sort((a, b) => a - b),
            ids(size - n)
        );
        const played = playOut('elimination', n, { seed: n });
        assert.equal(played.tables.length, n - 1, `n - 1 matches for ${n}`);
        assert.ok(played.state.championId);
        assert.equal(played.rounds, Math.log2(size));
    }
});

test('single elimination: losers share places by round, 3rd place match', () => {
    const { template, state } = playOut('elimination', 8, { seed: 4 });
    const places = bracketPlacements(template, state, ids(8));
    const labels = [...places.values()].map((entry) => entry.label).sort();
    assert.deepEqual(labels, ['1', '2', '3–4', '3–4', '5–8', '5–8', '5–8', '5–8']);

    const withThird = playOut('elimination', 8, { seed: 4, thirdPlace: true });
    assert.equal(withThird.tables.length, 8);
    const third = withThird.tables.find((table) => table.matchId === '3P');
    const finalRound = withThird.tables.find((table) => table.matchId === 'W3-1').round;
    assert.equal(third.round, finalRound, 'the 3rd place match plays alongside the final');
    const placed = bracketPlacements(withThird.template, withThird.state, ids(8));
    assert.equal(placed.get(third.winner).label, '3');
    assert.equal(placed.get(third.a === third.winner ? third.b : third.a).label, '4');
});

test('double elimination: two losses out, 2n-2 or 2n-1 matches, drop-ins', () => {
    for (let n = 2; n <= 64; n += 1) {
        for (const upsetFinal of [false, true]) {
            const { template, state, tables } = playOut('double', n, { seed: n * 3, upsetFinal });
            const losses = new Map();
            for (const table of tables) {
                const loser = table.winner === table.a ? table.b : table.a;
                losses.set(loser, (losses.get(loser) || 0) + 1);
            }
            const champion = state.championId;
            assert.ok(champion, `champion for ${n}`);
            for (const player of ids(n)) {
                const count = losses.get(player) || 0;
                if (player === champion) {
                    assert.ok(count <= 1, `champion lost ${count} (${n})`);
                } else {
                    assert.equal(count, 2, `player ${player} of ${n} lost ${count}`);
                }
            }
            assert.equal(tables.length, upsetFinal ? 2 * n - 1 : 2 * n - 2, `matches for ${n}`);
            if (n >= 4) {
                const placements = bracketPlacements(template, state, ids(n));
                assert.equal(placements.get(champion).label, '1');
                assert.equal([...placements.values()].filter((p) => p.label === '2').length, 1);
            }
        }
    }
});

test('double elimination without a reset ends after one grand final', () => {
    const { tables, state } = playOut('double', 8, { reset: false, upsetFinal: true });
    assert.equal(tables.length, 14);
    const final = tables.find((table) => table.matchId === 'GF');
    assert.equal(state.championId, final.winner);
});

test('losers drop into the losers bracket away from players they just met', () => {
    for (const size of [8, 16, 32, 64]) {
        const template = eliminationTemplate({ type: 'double', size });
        const losersMatches = template.matches.filter((match) => match.kind === 'L');
        assert.equal(losersMatches.length, size - 2);
        // Every winners-bracket match sends its loser to exactly one losers match.
        const dropped = losersMatches
            .flatMap((match) => [match.a, match.b])
            .filter((source) => source.loser)
            .map((source) => source.loser);
        const winnersIds = template.matches
            .filter((match) => match.kind === 'W')
            .map((match) => match.id);
        assert.deepEqual([...dropped].sort(), [...winnersIds].sort());
        // In the first drop-in round the losers come in reversed, so the loser of W2-1
        // doesn't meet a player from its own half of the first round.
        const firstDrop = template.matches.find(
            (match) => match.kind === 'L' && match.round === 2 && match.index === 1
        );
        assert.equal(firstDrop.a.loser, `W2-${size / 4}`);
    }
});

test('a dropped player gives a walkover; placings put them last', () => {
    const size = 4;
    const seeds = [1, 2, 3, 4];
    const template = eliminationTemplate({ type: 'elimination', size });
    const state = resolveBracket(template, { seeds, dropped: new Set([4]) });
    const first = state.results.get('W1-1');
    assert.equal(first.status, 'walkover');
    assert.equal(first.winner, 1);
    assert.deepEqual(state.ready, ['W1-2']);
});

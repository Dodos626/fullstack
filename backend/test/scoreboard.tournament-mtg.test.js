const test = require('node:test');
const assert = require('node:assert/strict');
const {
    buildRecords,
    computeTournamentStandings,
    withTiebreakers,
    pairSwiss,
    pairPods,
    commanderPods,
    podCutTables,
    podCutWaiting,
    cutWinners,
    draftPods,
    draftFirstRound,
    draftPlayoff,
    recommendedPodCut,
} = require('../modules/scoreboard/scoreboard.tournament');

const near = (actual, expected) =>
    assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≈ ${expected}`);
const entrants = (n) => Array.from({ length: n }, (_, index) => ({ playerId: index + 1 }));
let nextId = 1;
const match = (round, a, b, winner, games) => ({
    id: nextId++,
    round,
    shape: '1v1',
    meta: games ? { games, sides: [a, b] } : undefined,
    participants: [
        { playerId: a, result: winner === 'a' ? 'win' : winner === 'draw' ? 'draw' : 'loss' },
        { playerId: b, result: winner === 'b' ? 'win' : winner === 'draw' ? 'draw' : 'loss' },
    ],
});
const pod = (round, ids, winner) => ({
    id: nextId++,
    round,
    shape: 'ffa',
    participants: ids.map((playerId, seat) => ({
        playerId,
        seat: seat + 1,
        placement: winner === null ? null : playerId === winner ? 1 : 2,
        result: winner === null ? 'draw' : playerId === winner ? 'win' : 'loss',
    })),
});

test('draft pods are up to 8 and round 1 plays across the table', () => {
    const ids = Array.from({ length: 16 }, (_, index) => index + 1);
    const pods = draftPods(ids, { seed: 4 });
    assert.deepEqual(
        pods.map((entry) => entry.length),
        [8, 8]
    );
    assert.deepEqual(new Set(pods.flat()).size, 16);
    assert.deepEqual(
        draftPods(
            Array.from({ length: 17 }, (_, index) => index + 1),
            { seed: 1 }
        ).map((entry) => entry.length),
        [6, 6, 5]
    );

    const seats = [11, 12, 13, 14, 15, 16, 17, 18];
    assert.deepEqual(draftFirstRound(seats), {
        tables: [
            [11, 15],
            [12, 16],
            [13, 17],
            [14, 18],
        ],
        byes: [],
    });
    // Odd pod: the last seat gets the bye.
    assert.deepEqual(draftFirstRound([1, 2, 3, 4, 5]).byes, [5]);
    // Draft playoff: 1v5, 3v7, 2v6, 4v8 so seeds 1 and 2 meet only in the final.
    assert.deepEqual(draftPlayoff([1, 2, 3, 4, 5, 6, 7, 8]), [
        [1, 5],
        [3, 7],
        [2, 6],
        [4, 8],
    ]);
});

test('commander pods: fours, at most one pod of three, byes for the rest', () => {
    assert.deepEqual(commanderPods(11), { sizes: [4, 4, 3], byes: 0 });
    assert.deepEqual(commanderPods(13), { sizes: [4, 4, 4], byes: 1 });
    assert.deepEqual(commanderPods(14), { sizes: [4, 4, 4], byes: 2 });

    const records = buildRecords(entrants(10), [], { scoring: 'cedh' });
    const { tables, byes } = pairPods(records, { round: 1, seed: 2, byes: true });
    assert.deepEqual(
        tables.map((table) => table.length),
        [4, 4]
    );
    assert.equal(byes.length, 2);
});

test('a commander bye is a win with three phantom opponents at 20%', () => {
    const games = [pod(1, [1, 2, 3, 4], 1)];
    const rows = computeTournamentStandings(entrants(5), games, {
        scoring: 'cedh',
        byes: { 1: [5] },
    });
    const byId = Object.fromEntries(rows.map((row) => [row.playerId, row]));
    assert.equal(byId[5].points, 5);
    near(byId[5].omwp, 0.2);
    // Player 1 beat three players on 0 points: their win rates floor at 0.20.
    near(byId[1].omwp, 0.2);
    // Draws count towards the win rate as points (1 of 5).
    const drawn = computeTournamentStandings(entrants(4), [pod(1, [1, 2, 3, 4], null)], {
        scoring: 'cedh',
    });
    near(drawn[0].mwp, 0.2);
});

test('seat 1 goes to players who have started least', () => {
    const games = [pod(1, [1, 2, 3, 4], 1), pod(1, [5, 6, 7, 8], 5)];
    const records = withTiebreakers(buildRecords(entrants(8), games, { scoring: 'cedh' }), {
        scoring: 'cedh',
    });
    const { tables } = pairPods(records, { round: 2, seed: 9, byes: true });
    // Players 1 and 5 started round 1; neither starts round 2.
    for (const table of tables) {
        assert.ok(![1, 5].includes(table[0]), `seat 1 is ${table[0]}`);
    }
});

test('commander top cut: 4, 10 (seeds 1-2 wait) or 16, and a drawn pod goes to the higher seed', () => {
    assert.equal(recommendedPodCut(7), 0);
    assert.equal(recommendedPodCut(20), 4);
    assert.equal(recommendedPodCut(40), 10);
    assert.equal(recommendedPodCut(80), 16);
    const ten = Array.from({ length: 10 }, (_, index) => index + 1);
    assert.deepEqual(podCutWaiting(ten), [1, 2]);
    assert.deepEqual(podCutTables(ten)[0], [3, 6, 7, 10]);

    // Final pod seated in bracket order 16, 7, 3, 12 ends in a draw: seed 3 advances.
    const seeds = Array.from({ length: 16 }, (_, index) => index + 1);
    const final = { ...pod(6, [16, 7, 3, 12], null), status: 'completed' };
    assert.deepEqual(cutWinners([[16, 7, 3, 12]], [final], seeds), [3]);
});

test('exactly tied players stay tied: tiebreakers are not rounded before averaging', () => {
    // Players 1 and 2 have identical records against mirrored opponents.
    const games = [
        match(1, 1, 3, 'a', ['a', 'b', 'a']),
        match(1, 2, 4, 'a', ['a', 'b', 'a']),
        match(2, 1, 4, 'b', ['b', 'a', 'b']),
        match(2, 2, 3, 'b', ['b', 'a', 'b']),
    ];
    const rows = computeTournamentStandings(entrants(4), games, { scoring: 'mtr' });
    const byId = Object.fromEntries(rows.map((row) => [row.playerId, row]));
    assert.equal(byId[1].omwp, byId[2].omwp);
    assert.equal(byId[1].rank, byId[2].rank);
});

test('an intentional draw with no games counts as three drawn games', () => {
    const records = buildRecords(entrants(2), [match(1, 1, 2, 'draw')], { scoring: 'mtr' });
    assert.equal(records.get(1).gamePoints, 3);
    assert.equal(records.get(1).gamesPlayed, 3);
});

test('swiss keeps pair-downs to the minimum and table 1 is the top table', () => {
    // After round 1: 1, 3, 5 won; 2, 4, 6 lost. Round 2 should pair two winners together
    // and only one winner down.
    const games = [match(1, 1, 2, 'a'), match(1, 3, 4, 'a'), match(1, 5, 6, 'a')];
    const records = buildRecords(entrants(6), games, { scoring: 'mtr' });
    const { tables } = pairSwiss(records, { round: 2, seed: 5 });
    const winners = new Set([1, 3, 5]);
    const mixed = tables.filter(([a, b]) => winners.has(a) !== winners.has(b)).length;
    assert.equal(mixed, 1);
    assert.ok(winners.has(tables[0][0]) && winners.has(tables[0][1]), 'table 1 is two winners');
});

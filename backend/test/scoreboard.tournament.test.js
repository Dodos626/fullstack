const test = require('node:test');
const assert = require('node:assert/strict');
const {
    recommendedRounds,
    recommendedPodRounds,
    podSizes,
    buildRecords,
    computeTournamentStandings,
    pairSwiss,
    pairPods,
    cutPairings,
    podCutTables,
    cutWinners,
} = require('../modules/scoreboard/scoreboard.tournament');

const entrants = (n) => Array.from({ length: n }, (_, index) => ({ playerId: index + 1 }));
let nextId = 1;
const match = (round, a, b, result = 'a', scores) => ({
    id: nextId++,
    round,
    shape: '1v1',
    participants: [
        {
            playerId: a,
            result: result === 'a' ? 'win' : result === 'draw' ? 'draw' : 'loss',
            score: scores?.[0],
        },
        {
            playerId: b,
            result: result === 'b' ? 'win' : result === 'draw' ? 'draw' : 'loss',
            score: scores?.[1],
        },
    ],
});
const pod = (round, ids, winner) => ({
    id: nextId++,
    round,
    shape: 'ffa',
    participants: ids.map((playerId, seat) => ({
        playerId,
        seat: seat + 1,
        placement: winner === null ? 1 : playerId === winner ? 1 : 2,
        result: winner === null ? 'draw' : playerId === winner ? 'win' : 'loss',
    })),
});

test('recommended rounds follow the MTR table and cEDH practice', () => {
    assert.equal(recommendedRounds(8), 3);
    assert.equal(recommendedRounds(12), 5);
    assert.equal(recommendedRounds(40), 6);
    // TopDeck Multiplayer Tournament Addendum.
    assert.equal(recommendedPodRounds(12), 3);
    assert.equal(recommendedPodRounds(20), 4);
    assert.equal(recommendedPodRounds(64), 4);
    assert.equal(recommendedPodRounds(65), 5);
});

test('pod sizes prefer fours and never leave one or two players alone', () => {
    assert.deepEqual(podSizes(8), [4, 4]);
    assert.deepEqual(podSizes(9), [3, 3, 3]);
    assert.deepEqual(podSizes(10), [4, 3, 3]);
    assert.deepEqual(podSizes(11), [4, 4, 3]);
    assert.deepEqual(podSizes(6), [3, 3]);
    assert.deepEqual(podSizes(5), [5]);
    for (let n = 3; n <= 40; n += 1) {
        const sizes = podSizes(n);
        assert.equal(
            sizes.reduce((sum, size) => sum + size, 0),
            n
        );
        assert.ok(
            sizes.every((size) => size >= 3 && size <= 5),
            `n=${n}`
        );
    }
});

test('MTR points, byes and tiebreakers', () => {
    const games = [
        match(1, 1, 2, 'a', [2, 0]),
        match(1, 3, 4, 'a', [2, 1]),
        match(2, 1, 3, 'a', [2, 1]),
    ];
    const rows = computeTournamentStandings(entrants(5), games, {
        scoring: 'mtr',
        byes: { 1: [5] },
    });
    const byId = Object.fromEntries(rows.map((row) => [row.playerId, row]));

    assert.equal(byId[1].points, 6);
    assert.equal(byId[5].points, 3);
    assert.equal(byId[5].opponents.length, 0);
    // Player 1: 4 game wins out of 5 games → GW% 12/15.
    assert.equal(byId[1].gwp, 0.8);
    // Player 2 lost its only match: MW% floored at 1/3.
    assert.equal(byId[2].mwp, 1 / 3);
    // Player 1's opponents: 2 (1/3) and 3 (3/6 = 0.5), averaged unrounded.
    assert.equal(byId[1].omwp, (1 / 3 + 0.5) / 2);
    assert.equal(rows[0].playerId, 1);
});

test('swiss pairs within point groups, avoids rematches and gives one bye', () => {
    const games = [match(1, 1, 2), match(1, 3, 4), match(1, 5, 6)];
    const records = buildRecords(entrants(7), games, { scoring: 'mtr', byes: { 1: [7] } });
    const { tables, byes } = pairSwiss(records, { round: 2, seed: 42 });

    assert.equal(tables.length, 3);
    assert.equal(byes.length, 1);
    assert.notEqual(byes[0], 7, 'player 7 already had a bye');
    for (const [a, b] of tables) {
        const met = games.some(
            (game) =>
                game.participants.some((entry) => entry.playerId === a) &&
                game.participants.some((entry) => entry.playerId === b)
        );
        assert.ok(!met, `rematch ${a}-${b}`);
    }
    // The three winners (1, 3, 5) and bye player 7 lead; at least one winners table.
    const leaders = new Set([1, 3, 5, 7]);
    assert.ok(tables.some(([a, b]) => leaders.has(a) && leaders.has(b)));
});

test('swiss handles 8 players over 3 rounds without rematches', () => {
    const games = [];
    let records = buildRecords(entrants(8), games, { scoring: 'mtr' });
    for (let round = 1; round <= 3; round += 1) {
        const { tables, byes, rematches } = pairSwiss(records, { round, seed: 7 });
        assert.equal(tables.length, 4);
        assert.equal(byes.length, 0);
        assert.equal(rematches, 0);
        games.push(...tables.map(([a, b]) => match(round, a, b, a < b ? 'a' : 'b')));
        records = buildRecords(entrants(8), games, { scoring: 'mtr' });
    }
});

test('dropped players are not paired', () => {
    const list = entrants(4).map((entry) => ({ ...entry, dropped: entry.playerId === 4 }));
    const records = buildRecords(list, [], { scoring: 'mtr' });
    const { tables, byes } = pairSwiss(records, { round: 1, seed: 1 });
    assert.equal(tables.length, 1);
    assert.equal(byes.length, 1);
    assert.ok(![...tables.flat(), ...byes].includes(4));
});

test('cEDH pod scoring gives draws to everyone and ranks by opponent win rate', () => {
    const games = [pod(1, [1, 2, 3, 4], 1), pod(1, [5, 6, 7, 8], null)];
    const rows = computeTournamentStandings(entrants(8), games, { scoring: 'cedh' });
    const byId = Object.fromEntries(rows.map((row) => [row.playerId, row]));
    assert.equal(byId[1].points, 5);
    assert.equal(byId[5].points, 1);
    assert.equal(byId[2].points, 0);
    assert.equal(rows[0].playerId, 1);
});

test('placement scoring splits points between tied places', () => {
    const game = {
        id: 999,
        round: 1,
        shape: 'ffa',
        participants: [
            { playerId: 1, placement: 1, result: 'win' },
            { playerId: 2, placement: 2, result: 'loss' },
            { playerId: 3, placement: 2, result: 'loss' },
            { playerId: 4, placement: 4, result: 'loss' },
        ],
    };
    const records = buildRecords(entrants(4), [game], { scoring: 'placement' });
    assert.equal(records.get(1).points, 4);
    assert.equal(records.get(2).points, 2.5);
    assert.equal(records.get(4).points, 1);
});

test('pods avoid repeat opponents in later rounds when possible', () => {
    const games = [pod(1, [1, 2, 3, 4], 1), pod(1, [5, 6, 7, 8], 5)];
    const records = computeTournamentStandings(entrants(8), games, { scoring: 'cedh' });
    const map = new Map(records.map((row) => [row.playerId, row]));
    const { tables, rematches } = pairPods(map, { round: 2, seed: 3 });
    assert.equal(tables.length, 2);
    assert.ok(tables.every((table) => table.length === 4));
    // Two pods of four from two pods of four: at best two players from each old pod meet
    // again in each new pod, i.e. 4 repeated pairs.
    assert.equal(rematches, 4);
});

test('flesh and blood ranks earlier losses lower via cumulative match points', () => {
    // Player 1 lost round 1 then won; player 2 won round 1 then lost.
    const games = [
        match(1, 1, 3, 'b'),
        match(1, 2, 4, 'a'),
        match(2, 1, 4, 'a'),
        match(2, 2, 3, 'b'),
    ];
    const rows = computeTournamentStandings(entrants(4), games, { scoring: 'fab' });
    const byId = Object.fromEntries(rows.map((row) => [row.playerId, row]));
    assert.equal(byId[1].points, 1);
    assert.equal(byId[2].points, 1);
    assert.ok(byId[2].cmp > byId[1].cmp);
    assert.ok(
        rows.findIndex((row) => row.playerId === 2) < rows.findIndex((row) => row.playerId === 1)
    );
});

test('top cut brackets and pods', () => {
    assert.deepEqual(cutPairings([1, 2, 3, 4, 5, 6, 7, 8]), [
        [1, 8],
        [4, 5],
        [2, 7],
        [3, 6],
    ]);
    assert.deepEqual(podCutTables([11, 12, 13, 14]), [[11, 12, 13, 14]]);
    // Pods only cut to 4, 10 or 16.
    assert.deepEqual(podCutTables([11, 12, 13, 14, 15]), []);
    const ten = Array.from({ length: 10 }, (_, index) => index + 1);
    assert.deepEqual(podCutTables(ten), [
        [3, 6, 7, 10],
        [4, 5, 8, 9],
    ]);
    const sixteen = Array.from({ length: 16 }, (_, index) => index + 1);
    assert.deepEqual(podCutTables(sixteen)[0], [1, 8, 9, 16]);
    const finals = [match(4, 1, 8, 'a'), match(4, 4, 5, 'b')];
    assert.deepEqual(
        cutWinners(
            [
                [1, 8],
                [4, 5],
            ],
            finals
        ),
        [1, 5]
    );
    assert.equal(cutWinners([[2, 7]], finals), null);
});

test('late players: missed rounds count as losses or byes in records and standings', () => {
    // Round 1: 1 beats 2, 3 beats 4. Player 5 joins late before round 2.
    const games = [match(1, 1, 2), match(1, 3, 4)];
    const asLoss = buildRecords(entrants(5), games, { scoring: 'mtr', losses: { 1: [5] } });
    const late = asLoss.get(5);
    assert.equal(late.losses, 1);
    assert.equal(late.matches, 1);
    assert.equal(late.points, 0);
    assert.equal(late.byes, 0);
    assert.deepEqual(late.opponents, []);
    assert.equal(late.roundResults[1], 'loss');

    const asBye = buildRecords(entrants(5), games, { scoring: 'mtr', byes: { 1: [5] } });
    assert.equal(asBye.get(5).wins, 1);
    assert.equal(asBye.get(5).points, 3);

    const rows = computeTournamentStandings(entrants(5), games, {
        scoring: 'mtr',
        losses: { 1: [5] },
    });
    const place = (id) => rows.findIndex((row) => row.playerId === id);
    // A missed round counted as a loss ranks with the round-1 losers, not above them.
    assert.ok(place(5) > place(1) && place(5) > place(3));
    assert.equal(rows.find((row) => row.playerId === 5).points, 0);
});

test('late players with a missed-round loss pair in round 2 like other losers', () => {
    const games = [match(1, 1, 2), match(1, 3, 4)];
    const records = buildRecords(entrants(5), games, { scoring: 'mtr', losses: { 1: [5] } });
    const { tables, byes } = pairSwiss(records, { round: 2, seed: 9 });
    // Five players: one bye, which goes to a 0-point player (2, 4 or the late player 5).
    assert.equal(byes.length, 1);
    assert.ok([2, 4, 5].includes(byes[0]));
    const winners = tables.find((table) => table.includes(1));
    assert.ok(winners.includes(3), 'the two round-1 winners meet');
});

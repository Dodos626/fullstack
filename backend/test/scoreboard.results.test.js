const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeResults, pointsFor } = require('../modules/scoreboard/scoreboard.results');

const p = (playerId, extra = {}) => ({
    playerId,
    team: null,
    placement: null,
    result: null,
    ...extra,
});

test('1v1 accepts a win and a loss', () => {
    const [a, b] = normalizeResults('1v1', [p(1, { result: 'win' }), p(2, { result: 'loss' })]);

    assert.equal(a.result, 'win');
    assert.equal(a.placement, 1);
    assert.equal(b.result, 'loss');
    assert.equal(b.placement, 2);
});

test('1v1 accepts a draw', () => {
    const results = normalizeResults('1v1', [p(1, { result: 'draw' }), p(2, { result: 'draw' })]);

    assert.deepEqual(
        results.map((entry) => [entry.result, entry.placement]),
        [
            ['draw', 1],
            ['draw', 1],
        ]
    );
});

test('1v1 rejects two winners', () => {
    assert.throws(
        () => normalizeResults('1v1', [p(1, { result: 'win' }), p(2, { result: 'win' })]),
        /win and a loss/
    );
});

test('1v1 requires exactly two players', () => {
    assert.throws(() => normalizeResults('1v1', [p(1, { result: 'win' })]), /needs 2 players/);
});

test('duplicate players are rejected', () => {
    assert.throws(
        () => normalizeResults('ffa', [p(1, { placement: 1 }), p(1, { placement: 2 })]),
        /only appear once/
    );
});

test('free-for-all derives a single winner from placements', () => {
    const results = normalizeResults('ffa', [
        p(1, { placement: 2 }),
        p(2, { placement: 1 }),
        p(3, { placement: 3 }),
        p(4, { placement: 4 }),
    ]);

    assert.deepEqual(
        results.map((entry) => entry.result),
        ['loss', 'win', 'loss', 'loss']
    );
});

test('free-for-all shared first place is a draw', () => {
    const results = normalizeResults('ffa', [
        p(1, { placement: 1 }),
        p(2, { placement: 1 }),
        p(3, { placement: 3 }),
    ]);

    assert.deepEqual(
        results.map((entry) => entry.result),
        ['draw', 'draw', 'loss']
    );
});

test('free-for-all allows ties below first place and gives equal placement points', () => {
    const results = normalizeResults('ffa', [
        p(1, { placement: 1 }),
        p(2, { placement: 2 }),
        p(3, { placement: 3 }),
        p(4, { placement: 3 }),
    ]);
    const config = { win: 3, draw: 1, loss: 0, participation: 0, placement: [4, 3, 2, 1] };

    assert.deepEqual(
        results.map((entry) => entry.result),
        ['win', 'loss', 'loss', 'loss']
    );
    assert.equal(pointsFor(config, 'ffa', results[2]), 2);
    assert.equal(pointsFor(config, 'ffa', results[3]), 2);
});

test('free-for-all accepts competition-style gaps after a tie', () => {
    const results = normalizeResults('ffa', [
        p(1, { placement: 1 }),
        p(2, { placement: 2 }),
        p(3, { placement: 2 }),
        p(4, { placement: 4 }),
    ]);

    assert.deepEqual(
        results.map((entry) => entry.placement),
        [1, 2, 2, 4]
    );
});

test('teams can tie below first place', () => {
    const results = normalizeResults('teams', [
        p(1, { team: 1, placement: 1 }),
        p(2, { team: 2, placement: 2 }),
        p(3, { team: 3, placement: 2 }),
    ]);

    assert.deepEqual(
        results.map((entry) => entry.result),
        ['win', 'loss', 'loss']
    );
});

test('free-for-all requires a first place', () => {
    assert.throws(
        () =>
            normalizeResults('ffa', [
                p(1, { placement: 2 }),
                p(2, { placement: 3 }),
                p(3, { placement: 3 }),
            ]),
        /finish first/
    );
});

test('teams share a result and placement', () => {
    const results = normalizeResults('teams', [
        p(1, { team: 1, placement: 1 }),
        p(2, { team: 1, placement: 1 }),
        p(3, { team: 2, placement: 2 }),
        p(4, { team: 2, placement: 2 }),
    ]);

    assert.deepEqual(
        results.map((entry) => entry.result),
        ['win', 'win', 'loss', 'loss']
    );
});

test('teams reject teammates with different placements', () => {
    assert.throws(
        () =>
            normalizeResults('teams', [
                p(1, { team: 1, placement: 1 }),
                p(2, { team: 1, placement: 2 }),
                p(3, { team: 2, placement: 2 }),
            ]),
        /same team/
    );
});

test('teams need at least two teams', () => {
    assert.throws(
        () =>
            normalizeResults('teams', [
                p(1, { team: 1, placement: 1 }),
                p(2, { team: 1, placement: 1 }),
            ]),
        /two teams/
    );
});

test('co-op applies the group outcome to everyone', () => {
    const results = normalizeResults('coop', [p(1), p(2), p(3)], { outcome: 'win' });

    assert.ok(results.every((entry) => entry.result === 'win' && entry.team === 1));
    assert.throws(() => normalizeResults('coop', [p(1)], {}), /won or lost/);
});

test('points use the placement table for free-for-all games', () => {
    const config = { win: 3, draw: 1, loss: 0, participation: 1, placement: [4, 2, 1, 0] };

    assert.equal(pointsFor(config, 'ffa', { placement: 1, result: 'win' }), 5);
    assert.equal(pointsFor(config, 'ffa', { placement: 3, result: 'loss' }), 2);
    assert.equal(pointsFor(config, '1v1', { placement: 1, result: 'win' }), 4);
    assert.equal(pointsFor(config, '1v1', { placement: null, result: null }), 0);
});

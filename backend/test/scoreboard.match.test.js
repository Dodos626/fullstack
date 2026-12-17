const test = require('node:test');
const assert = require('node:assert/strict');
const { bestOfFor, resolveMatch } = require('../modules/scoreboard/scoreboard.match');
const { getFormat } = require('../modules/scoreboard/games');
const { buildRecords } = require('../modules/scoreboard/scoreboard.tournament');

test('best-of comes from the tournament, then the leaderboard, then the format', () => {
    const duel = getFormat('mtg', 'duel');
    assert.equal(bestOfFor({ format: duel, shape: '1v1' }), 3);
    assert.equal(
        bestOfFor({ format: duel, shape: '1v1', leaderboard: { pointsConfig: { bestOf: 5 } } }),
        5
    );
    assert.equal(
        bestOfFor({
            format: duel,
            shape: '1v1',
            leaderboard: { pointsConfig: { bestOf: 5 } },
            tournament: { meta: { bestOf: 1 } },
        }),
        1
    );
    // Commander pods and Flesh and Blood are single games.
    assert.equal(bestOfFor({ format: getFormat('mtg', 'commander'), shape: 'ffa' }), 1);
    assert.equal(bestOfFor({ format: getFormat('fab', 'cc'), shape: '1v1' }), 1);
});

test('a match is decided by the games won, with drawn games allowed', () => {
    assert.deepEqual(resolveMatch(['a', 'b', 'a'], 3), {
        scores: [2, 1],
        results: ['win', 'loss'],
        finished: true,
    });
    assert.deepEqual(resolveMatch(['b', 'b'], 3).results, ['loss', 'win']);
    assert.throws(() => resolveMatch(['a', 'draw', 'b'], 3), /Nobody has won 2 games/);
    // Time ran out: the match ends as it stands.
    assert.deepEqual(resolveMatch(['a', 'draw', 'b'], 3, { ended: true }), {
        scores: [1, 1],
        results: ['draw', 'draw'],
        finished: false,
    });
    assert.deepEqual(resolveMatch(['a'], 3, { ended: true }).results, ['win', 'loss']);
    assert.deepEqual(resolveMatch(['a', 'b', 'a', 'b', 'a'], 5).scores, [3, 2]);
    assert.throws(() => resolveMatch(['a', 'a', 'b'], 3), /already won/);
    assert.throws(() => resolveMatch([], 3), /winner of each game/);
    assert.throws(() => resolveMatch(['x'], 3), /won by one of the players/);
});

test('game-win percentage counts drawn games from the game list', () => {
    const records = buildRecords(
        [{ playerId: 1 }, { playerId: 2 }],
        [
            {
                id: 1,
                round: 1,
                shape: '1v1',
                meta: { games: ['b', 'draw', 'b'], sides: [2, 1] },
                participants: [
                    { playerId: 1, result: 'win', score: 2 },
                    { playerId: 2, result: 'loss', score: 0 },
                ],
            },
        ],
        { scoring: 'mtr' }
    );
    // Player 1 is side 'b': two game wins and a draw out of three games.
    assert.equal(records.get(1).gamePoints, 7);
    assert.equal(records.get(1).gamesPlayed, 3);
    assert.equal(records.get(2).gamePoints, 1);
});

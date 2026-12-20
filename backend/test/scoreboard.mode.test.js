const test = require('node:test');
const assert = require('node:assert/strict');
const { leaderboardPoints } = require('../modules/scoreboard/scoreboard.mode');
const { computeStandings, computeBreakdowns } = require('../modules/scoreboard/scoreboard.stats');
const {
    leaderboardCreateSchema,
    leaderboardUpdateSchema,
} = require('../modules/scoreboard/scoreboard.schemas');
const { reportPayload } = require('../modules/scoreboard/scoreboard.report');

test('leaderboards default to competitive; partial edits do not reset their mode', () => {
    assert.equal(
        leaderboardCreateSchema.parse({ name: 'Test', gameType: 'mtg', format: 'duel' }).mode,
        'competitive'
    );
    assert.equal(leaderboardUpdateSchema.parse({ name: 'Renamed' }).mode, undefined);
    assert.equal(
        leaderboardCreateSchema.safeParse({
            name: 'Test',
            gameType: 'mtg',
            format: 'duel',
            mode: 'other',
        }).success,
        false
    );
});

test('casual standings count match wins and ignore all configurable bonuses', () => {
    const pointsConfig = leaderboardPoints('casual', {
        win: 20,
        draw: 10,
        loss: 5,
        participation: 10,
        placement: [50, 40, 30],
        bestOf: 3,
    });
    assert.equal(pointsConfig.bestOf, 3);
    const games = [
        {
            id: 1,
            shape: '1v1',
            playedAt: '2026-12-20',
            meta: { games: ['a', 'b', 'a'] },
            pointsConfig,
            participants: [
                { playerId: 1, result: 'win', meta: { deck: 'Red' } },
                { playerId: 2, result: 'loss', meta: { deck: 'Blue' } },
            ],
        },
        {
            id: 2,
            shape: 'ffa',
            playedAt: '2026-12-20',
            pointsConfig,
            participants: [
                { playerId: 1, result: 'draw', placement: 1, meta: { deck: 'Red' } },
                { playerId: 2, result: 'draw', placement: 1, meta: { deck: 'Blue' } },
                { playerId: 3, result: 'loss', placement: 3, meta: {} },
            ],
        },
    ];
    const rows = computeStandings(games);
    assert.equal(rows[0].playerId, 1);
    assert.equal(rows[0].points, 1);
    assert.equal(rows[0].wins, 1);
    assert.equal(rows[1].points, 0);
    const stats = computeBreakdowns(games, { participantFieldKeys: ['deck'] });
    assert.equal(stats.fields.deck.find((row) => row.value === 'Red').wins, 1);
    assert.equal(computeStandings(games.slice(1))[0].points, 0);
});

test('reported tournament details survive while seats and table identity stay protected', () => {
    const game = {
        shape: '1v1',
        round: 1,
        tableNumber: 2,
        participants: [
            { playerId: 1, meta: { seat: 1 } },
            { playerId: 2, meta: { seat: 2 } },
        ],
    };
    const payload = reportPayload(game, {
        shape: '1v1',
        round: 99,
        meta: { games: ['a', 'a'] },
        participants: [
            { playerId: 1, result: 'win', meta: { deck: 'Red', colors: ['R'], seat: 2 } },
            { playerId: 2, result: 'loss', meta: { hero: 'Bravo', seat: 1 } },
        ],
    });
    assert.equal(payload.round, 1);
    assert.deepEqual(payload.participants[0].meta, { deck: 'Red', colors: ['R'], seat: 1 });
    assert.equal(payload.participants[1].meta.hero, 'Bravo');
    assert.deepEqual(payload.meta.games, ['a', 'a']);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { playerOfMonth } = require('../modules/scoreboard/scoreboard.month');
const { nightOf, monthOf, longestWeekStreak } = require('../modules/scoreboard/scoreboard.time');

const game = (playedAt, results) => ({
    playedAt,
    participants: Object.entries(results).map(([playerId, result]) => ({
        playerId: Number(playerId),
        result,
    })),
});

test('club time: a night past midnight is one night, months follow Athens', () => {
    // 23:30 and 01:30 Athens time (UTC+2 in December) on the same game night.
    assert.equal(nightOf('2026-12-04T21:30:00Z'), '2026-12-04');
    assert.equal(nightOf('2026-12-04T23:30:00Z'), '2026-12-04');
    // New Year's night still belongs to December.
    assert.equal(monthOf('2026-12-31T23:30:00Z'), '2026-12');
    assert.equal(monthOf('2027-01-01T12:00:00Z'), '2027-01');
});

test('weekly streaks count consecutive calendar weeks', () => {
    assert.equal(longestWeekStreak(['2026-11-30', '2026-12-06', '2026-12-09', '2026-12-14']), 3);
    assert.equal(longestWeekStreak(['2026-12-01', '2026-12-15']), 1);
    assert.equal(longestWeekStreak([]), 0);
});

test('player of the month: events plus wins, ties by win rate then matches, two events minimum', () => {
    const games = [
        // Night 1 (Dec 4): 1 beats 2, 3 beats 4, 1 beats 3 after midnight.
        game('2026-12-04T19:00:00Z', { 1: 'win', 2: 'loss' }),
        game('2026-12-04T19:30:00Z', { 3: 'win', 4: 'loss' }),
        game('2026-12-04T23:30:00Z', { 1: 'win', 3: 'loss' }),
        // Night 2 (Dec 11).
        game('2026-12-11T19:00:00Z', { 2: 'win', 3: 'loss' }),
        game('2026-12-11T19:00:00Z', { 4: 'win', 5: 'loss' }),
        // Another month: ignored.
        game('2026-11-27T19:00:00Z', { 5: 'win', 1: 'loss' }),
    ];
    const rows = playerOfMonth(games, '2026-12');
    const pick = (id) => rows.find((row) => row.playerId === id);
    // Player 1 played only one night: not eligible despite two wins.
    assert.equal(pick(1), undefined);
    assert.equal(pick(5), undefined);
    assert.deepEqual(
        rows.map((row) => [row.playerId, row.points, row.rank]),
        [
            // 3: 2 events + 1 win = 3 points, 33.3% over 3 matches.
            // 2 and 4: 2 events + 1 win = 3 points, 50% over 2 matches: ahead on win rate.
            [2, 3, 1],
            [4, 3, 1],
            [3, 3, 3],
        ]
    );
});

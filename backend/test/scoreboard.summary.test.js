const test = require('node:test');
const assert = require('node:assert/strict');
const { computeSummary, yearsPlayed } = require('../modules/scoreboard/scoreboard.summary');

let nextId = 1;
const game = (date, gameType, participants, meta = {}, format = 'commander') => ({
    id: nextId++,
    shape: participants.length > 2 ? 'ffa' : '1v1',
    playedAt: new Date(date).toISOString(),
    meta,
    leaderboard: { gameType, format },
    participants: participants.map(([playerId, result, extra = {}], index) => ({
        playerId,
        team: null,
        placement: result === 'win' ? 1 : index + 1,
        result,
        meta: extra,
    })),
});

const games = [
    game('2025-12-30T19:00:00Z', 'mtg', [
        [1, 'win', { commander: 'Edgar' }],
        [2, 'loss'],
    ]),
    // 2026-03-06 is a Friday
    game('2026-03-06T19:00:00Z', 'mtg', [
        [1, 'win', { commander: 'Atraxa' }],
        [2, 'loss'],
    ]),
    game('2026-03-06T21:00:00Z', 'mtg', [
        [1, 'win', { commander: 'Atraxa' }],
        [3, 'loss'],
    ]),
    game('2026-03-13T19:00:00Z', 'mtg', [
        [1, 'loss', { commander: 'Atraxa' }],
        [2, 'win'],
    ]),
    game(
        '2026-05-02T15:00:00Z',
        'boardgame',
        [
            [1, 'win'],
            [2, 'loss'],
        ],
        {
            title: 'Catan',
            durationMinutes: 90,
        }
    ),
    game(
        '2026-05-03T15:00:00Z',
        'boardgame',
        [
            [1, 'loss'],
            [2, 'win'],
        ],
        {
            title: 'Catan',
            durationMinutes: 60,
        }
    ),
    game(
        '2026-06-01T15:00:00Z',
        'fab',
        [
            [1, 'win', { hero: 'Kano' }],
            [2, 'loss'],
        ],
        {},
        'cc'
    ),
    game(
        '2026-06-02T15:00:00Z',
        'fab',
        [
            [3, 'win'],
            [2, 'loss'],
        ],
        {},
        'cc'
    ),
];

test('years are listed newest first', () => {
    assert.deepEqual(yearsPlayed(games, 1), [2026, 2025]);
    assert.deepEqual(yearsPlayed(games, 3), [2026]);
});

test('summary totals, busiest month, favourite day and best night', () => {
    const summary = computeSummary(games, 1, 2026);

    assert.equal(summary.year, 2026);
    assert.deepEqual(
        [summary.totals.games, summary.totals.wins, summary.totals.losses, summary.totals.draws],
        [6, 4, 2, 0]
    );
    assert.equal(summary.totals.winRate, 66.7);
    assert.equal(summary.totals.daysPlayed, 5);
    assert.equal(summary.totals.hoursPlayed, 2.5);
    assert.deepEqual(summary.busiestMonth, { month: 3, games: 3 });
    assert.deepEqual(summary.favouriteDay, { weekday: 5, games: 3 });
    assert.deepEqual(summary.bestNight, { date: '2026-03-06', wins: 2, games: 2 });
    assert.equal(summary.longestWinStreak, 2);
    assert.equal(summary.firsts.firstGameAt, '2026-03-06T19:00:00.000Z');
});

test('summary favourites and rivals', () => {
    const summary = computeSummary(games, 1, 2026);

    assert.deepEqual(summary.topCommander, { name: 'Atraxa', games: 3, wins: 2 });
    assert.deepEqual(summary.topHero, { name: 'Kano', games: 1, wins: 1 });
    assert.deepEqual(summary.topBoardGame, { title: 'Catan', games: 2, wins: 1 });
    assert.equal(summary.mostPlayedOpponent.playerId, 2);
    assert.equal(summary.mostPlayedOpponent.games, 5);
    assert.equal(summary.favouriteOpponent.playerId, 2);
    assert.equal(summary.nemesis, null);
    assert.deepEqual(
        summary.byGameType.map((entry) => entry.gameType),
        ['mtg', 'boardgame', 'fab']
    );
});

test('badges earned this year exclude earlier years', () => {
    const summary = computeSummary(games, 1, 2026);
    const ids = summary.badgesEarnedThisYear.map((badge) => badge.id);

    assert.ok(!ids.includes('firstGame'));
    assert.ok(!ids.includes('firstWin'));
    assert.ok(ids.includes('fabFirstWin'));
    assert.ok(summary.badgesEarnedThisYear.every((badge) => badge.earnedAt.startsWith('2026')));
});

test('an empty year returns zeroed totals', () => {
    const summary = computeSummary(games, 1, 2020);

    assert.equal(summary.totals.games, 0);
    assert.equal(summary.busiestMonth, null);
    assert.equal(summary.topCommander, null);
    assert.deepEqual(summary.badgesEarnedThisYear, []);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    rate,
    key,
    opponentsOf,
    tally,
    longestRun,
    trailingRun,
    bracketRounds,
    roundPlayerIds,
} = require('../modules/scoreboard/scoreboard.util');
const {
    yearOf,
    weekdayOf,
    yearRange,
    lastMonths,
    nightOf,
} = require('../modules/scoreboard/scoreboard.time');
const { computeSummary, yearsPlayed } = require('../modules/scoreboard/scoreboard.summary');
const { computeChallengeProgress } = require('../modules/scoreboard/scoreboard.challenges');
const { computePlayerInsights } = require('../modules/scoreboard/scoreboard.stats');

test('win rate has one decimal', () => {
    assert.equal(rate(1, 3), 33.3);
    assert.equal(rate(2, 3), 66.7);
    assert.equal(rate(0, 0), 0);
});

test('keys ignore case and surrounding spaces', () => {
    assert.equal(key('  Atraxa '), 'atraxa');
    assert.equal(key(5), '');
});

test('opponents skip teammates, players without a result and co-op games', () => {
    const p = (playerId, team, result = 'loss') => ({ playerId, team, result });
    const teams = { shape: 'teams', participants: [p(1, 1), p(2, 1), p(3, 2), p(4, 2, null)] };
    assert.deepEqual(
        opponentsOf(teams, teams.participants[0]).map((entry) => entry.playerId),
        [3]
    );
    const coop = { shape: 'coop', participants: [p(1, 1), p(2, 1)] };
    assert.deepEqual(opponentsOf(coop, coop.participants[0]), []);
});

test('tally and runs', () => {
    const row = { games: 0, wins: 0, draws: 0, losses: 0 };
    ['win', 'draw', 'loss', 'win'].forEach((result) => tally(row, result));
    assert.deepEqual(row, { games: 4, wins: 2, draws: 1, losses: 1 });
    assert.equal(longestRun(['win', 'win', 'loss', 'win'], 'win'), 2);
    assert.deepEqual(trailingRun(['a', 'b', 'b']), { value: 'b', count: 2 });
    assert.equal(trailingRun([]), null);
});

test('bracket rounds read sections and plain round lists', () => {
    const round = {
        tables: [{ slots: [{ playerId: 1 }, { playerId: 2 }] }],
        waiting: [{ playerId: 3 }],
    };
    assert.deepEqual(roundPlayerIds(round), [1, 2, 3]);
    assert.equal(bracketRounds({ sections: [{ rounds: [round] }, { rounds: [round] }] }).length, 2);
    assert.equal(bracketRounds({ rounds: [round] }).length, 1);
    assert.deepEqual(bracketRounds({ rounds: 2 }), []);
    assert.deepEqual(bracketRounds(null), []);
});

test("club time: New Year's night belongs to the old year", () => {
    // 01:30 Athens on 1 January is still the 31 December game night.
    assert.equal(yearOf('2026-12-31T23:30:00Z'), 2026);
    assert.equal(yearOf('2027-01-01T03:00:00Z'), 2026);
    assert.equal(yearOf('2027-01-01T12:00:00Z'), 2027);
    // 2026-12-31 is a Thursday.
    assert.equal(weekdayOf(nightOf('2027-01-01T01:00:00Z')), 4);
    const { from, to } = yearRange(2026);
    assert.ok(from < new Date('2026-01-01T00:00:00+02:00'));
    assert.ok(to > new Date('2027-01-01T05:59:00+02:00'));
    assert.deepEqual(lastMonths(3, new Date('2027-01-01T01:00:00Z')), [
        '2026-10',
        '2026-11',
        '2026-12',
    ]);
});

const game = (id, playedAt, participants) => ({
    id,
    shape: '1v1',
    playedAt,
    meta: {},
    leaderboard: { gameType: 'mtg', format: 'duel' },
    leaderboardId: 1,
    participants: participants.map(([playerId, result]) => ({
        playerId,
        result,
        placement: result === 'win' ? 1 : 2,
        meta: {},
    })),
});

test('year in review counts a game after midnight on New Year in the old year', () => {
    const games = [
        // Thursday 31 December 2026, 21:00 Athens.
        game(1, '2026-12-31T19:00:00Z', [
            [1, 'win'],
            [2, 'loss'],
        ]),
        // 01:00 Athens on 1 January: same night.
        game(2, '2026-12-31T23:00:00Z', [
            [1, 'win'],
            [2, 'loss'],
        ]),
    ];
    assert.deepEqual(yearsPlayed(games, 1), [2026]);
    const summary = computeSummary(games, 1, 2026);
    assert.equal(summary.totals.games, 2);
    assert.equal(summary.totals.daysPlayed, 1);
    assert.deepEqual(summary.busiestMonth, { month: 12, games: 2 });
    assert.deepEqual(summary.favouriteDay, { weekday: 4, games: 2 });
    assert.deepEqual(summary.bestNight, { date: '2026-12-31', wins: 2, games: 2 });
    assert.equal(computeSummary(games, 1, 2027).totals.games, 0);
});

test('game days and days played count club nights', () => {
    const games = [
        game(1, '2026-12-04T20:00:00Z', [
            [1, 'win'],
            [2, 'loss'],
        ]),
        game(2, '2026-12-04T23:30:00Z', [
            [1, 'loss'],
            [2, 'win'],
        ]),
    ];
    const challenge = {
        metric: 'gameDays',
        target: 2,
        startsAt: '2026-12-01T00:00:00Z',
        endsAt: '2026-12-31T00:00:00Z',
    };
    assert.equal(computeChallengeProgress(challenge, games)[0].value, 1);
    const insights = computePlayerInsights(games, 1, { now: new Date('2026-12-20T12:00:00Z') });
    assert.equal(insights.daysPlayed, 1);
    assert.equal(insights.monthly.at(-1).month, '2026-12');
    assert.equal(insights.monthly.at(-1).games, 2);
});

test('first played ignores games without a result', () => {
    const games = [
        game(1, '2026-12-01T19:00:00Z', [
            [1, null],
            [2, 'win'],
        ]),
        game(2, '2026-12-02T19:00:00Z', [
            [1, 'win'],
            [2, 'loss'],
        ]),
    ];
    assert.equal(computePlayerInsights(games, 1).firstPlayedAt, '2026-12-02T19:00:00Z');
});

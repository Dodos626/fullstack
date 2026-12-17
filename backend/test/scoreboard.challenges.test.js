const test = require('node:test');
const assert = require('node:assert/strict');
const {
    computeChallengeProgress,
    statusOf,
} = require('../modules/scoreboard/scoreboard.challenges');

let nextId = 1;
const at = (day, hour = 19) => new Date(Date.UTC(2026, 11, day, hour)).toISOString();
const game = (
    gameType,
    participants,
    { day, hour, meta = {}, leaderboardId = 1, ...rest } = {}
) => ({
    id: nextId++,
    leaderboardId,
    tournamentId: null,
    playedAt: at(day, hour),
    meta,
    leaderboard: { gameType, format: gameType === 'boardgame' ? 'competitive' : 'standard' },
    participants,
    ...rest,
});
const p = (playerId, result, meta = {}) => ({ playerId, result, meta });
const challenge = (metric, target, extra = {}) => ({
    metric,
    target,
    gameType: null,
    leaderboardId: null,
    startsAt: at(1, 0),
    endsAt: at(31, 23),
    ...extra,
});
const row = (rows, playerId) => rows.find((entry) => entry.playerId === playerId);

test('games played and wins only count games inside the date range', () => {
    const games = [
        game('mtg', [p(1, 'win'), p(2, 'loss')], { day: 2 }),
        game('mtg', [p(1, 'loss'), p(2, 'win')], { day: 3 }),
        game('mtg', [p(1, 'win'), p(2, 'loss')], { day: 1, hour: 0, playedAt: at(1, 0) }),
        {
            ...game('mtg', [p(1, 'win'), p(2, 'loss')], { day: 1 }),
            playedAt: '2026-11-30T10:00:00Z',
        },
    ];
    const played = computeChallengeProgress(challenge('gamesPlayed', 3), games);
    const wins = computeChallengeProgress(challenge('wins', 2), games);

    assert.deepEqual(row(played, 1), {
        playerId: 1,
        value: 3,
        completed: true,
        completedAt: at(3),
    });
    assert.equal(row(wins, 1).value, 2);
    assert.equal(row(wins, 2).completed, false);
    assert.equal(wins[0].playerId, 1);
});

test('distinct titles, commanders, heroes and game days', () => {
    const games = [
        game('boardgame', [p(1, 'win'), p(2, 'loss')], { day: 2, meta: { title: 'Azul' } }),
        game('boardgame', [p(1, 'win')], { day: 2, meta: { title: 'azul ' } }),
        game('catan', [p(1, 'loss'), p(2, 'win')], { day: 4 }),
        game(
            'mtg',
            [p(1, 'win', { commander: 'Atraxa' }), p(2, 'loss', { commander: 'Kenrith' })],
            {
                day: 5,
            }
        ),
        game('mtg', [p(1, 'win', { commander: 'atraxa' })], { day: 6 }),
        game('fab', [p(1, 'win', { hero: 'Kano' }), p(2, 'loss', { hero: 'Dash' })], { day: 6 }),
    ];

    assert.equal(row(computeChallengeProgress(challenge('distinctTitles', 2), games), 1).value, 2);
    assert.equal(
        row(computeChallengeProgress(challenge('distinctCommanders', 1), games), 1).value,
        1
    );
    assert.equal(row(computeChallengeProgress(challenge('distinctHeroes', 1), games), 2).value, 1);
    assert.equal(row(computeChallengeProgress(challenge('gameDays', 4), games), 1).value, 4);
});

test('tournaments played counts each event once', () => {
    const games = [
        game('mtg', [p(1, 'win'), p(2, 'loss')], { day: 2, tournamentId: 9 }),
        game('mtg', [p(1, 'win'), p(3, 'loss')], { day: 2, tournamentId: 9 }),
        game('mtg', [p(1, 'loss'), p(3, 'win')], { day: 9, tournamentId: 10 }),
        game('mtg', [p(1, 'win'), p(3, 'loss')], { day: 10 }),
    ];
    const rows = computeChallengeProgress(challenge('tournamentsPlayed', 2), games);

    assert.equal(row(rows, 1).value, 2);
    assert.equal(row(rows, 1).completedAt, at(9));
    assert.equal(row(rows, 3).value, 2);
});

test('game type and leaderboard filters, and pending games are ignored', () => {
    const games = [
        game('mtg', [p(1, 'win'), p(2, 'loss')], { day: 2, leaderboardId: 1 }),
        game('mtg', [p(1, 'win'), p(2, 'loss')], { day: 3, leaderboardId: 2 }),
        game('fab', [p(1, 'win'), p(2, 'loss')], { day: 3, leaderboardId: 3 }),
        game('mtg', [p(1, null), p(2, null)], { day: 4, leaderboardId: 1 }),
    ];

    assert.equal(
        row(computeChallengeProgress(challenge('gamesPlayed', 5, { gameType: 'mtg' }), games), 1)
            .value,
        2
    );
    assert.equal(
        row(computeChallengeProgress(challenge('gamesPlayed', 5, { leaderboardId: 1 }), games), 1)
            .value,
        1
    );
});

test('status follows the dates', () => {
    const now = new Date(at(15));
    assert.equal(statusOf(challenge('wins', 1), now), 'active');
    assert.equal(statusOf(challenge('wins', 1, { startsAt: at(20) }), now), 'upcoming');
    assert.equal(statusOf(challenge('wins', 1, { endsAt: at(10) }), now), 'ended');
});

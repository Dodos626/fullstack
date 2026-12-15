const test = require('node:test');
const assert = require('node:assert/strict');
const {
    computeStandings,
    computeHeadToHead,
    computeFieldStats,
    streakFromResults,
    computeRivalry,
    computePlayerInsights,
    computeLeaderboardInsights,
    pickRivals,
} = require('../modules/scoreboard/scoreboard.stats');

const pointsConfig = { win: 3, draw: 1, loss: 0, participation: 0 };
let nextId = 1;
const game = (shape, participants, meta = {}, day = nextId) => ({
    id: nextId++,
    shape,
    playedAt: new Date(Date.UTC(2026, 0, day)).toISOString(),
    meta,
    pointsConfig,
    participants,
});
const win = (playerId, meta = {}) => ({ playerId, team: null, placement: 1, result: 'win', meta });
const loss = (playerId, placement = 2, meta = {}) => ({
    playerId,
    team: null,
    placement,
    result: 'loss',
    meta,
});

const games = [
    game('1v1', [win(1), loss(2)]),
    game('1v1', [win(1), loss(3)]),
    game('1v1', [win(2), loss(1)]),
    game('ffa', [win(3, { commander: 'Atraxa' }), loss(1, 2, { commander: 'Edgar' }), loss(2, 3)], {
        title: 'Catan',
    }),
];

test('standings rank by points and expose form and streaks', () => {
    const standings = computeStandings(games);
    const first = standings[0];

    assert.equal(first.playerId, 1);
    assert.equal(first.points, 6);
    assert.equal(first.games, 4);
    assert.equal(first.winRate, 50);
    assert.deepEqual(first.form, ['W', 'W', 'L', 'L']);
    assert.deepEqual(first.streak, { type: 'L', count: 2 });
    assert.equal(first.bestWinStreak, 2);
    assert.equal(standings[1].rank, 2);
});

test('tied points and win rates share a rank', () => {
    const standings = computeStandings([
        game('1v1', [win(5), loss(6)]),
        game('1v1', [win(6), loss(5)]),
    ]);

    assert.equal(standings[0].rank, 1);
    assert.equal(standings[1].rank, 1);
});

test('head-to-head counts placements against each opponent', () => {
    const records = computeHeadToHead(games, 1);
    const vsTwo = records.find((record) => record.playerId === 2);
    const vsThree = records.find((record) => record.playerId === 3);

    assert.deepEqual([vsTwo.wins, vsTwo.losses, vsTwo.games], [2, 1, 3]);
    assert.deepEqual([vsThree.wins, vsThree.losses, vsThree.games], [1, 1, 2]);
});

test('players tied below first count as a draw against each other', () => {
    const records = computeHeadToHead(
        [
            game('ffa', [
                win(7),
                loss(8, 2),
                { playerId: 9, team: null, placement: 3, result: 'loss' },
                { playerId: 10, team: null, placement: 3, result: 'loss' },
            ]),
        ],
        9
    );

    assert.deepEqual(
        records.map((record) => [record.playerId, record.wins, record.draws, record.losses]),
        [
            [7, 0, 0, 1],
            [8, 0, 0, 1],
            [10, 0, 1, 0],
        ]
    );
});

test('head-to-head ignores teammates and co-op games', () => {
    const teamGames = [
        game('teams', [
            { playerId: 1, team: 1, placement: 1, result: 'win' },
            { playerId: 2, team: 1, placement: 1, result: 'win' },
            { playerId: 3, team: 2, placement: 2, result: 'loss' },
        ]),
        game('coop', [
            { playerId: 1, team: 1, placement: null, result: 'win' },
            { playerId: 3, team: 1, placement: null, result: 'win' },
        ]),
    ];
    const records = computeHeadToHead(teamGames, 1);

    assert.deepEqual(
        records.map((record) => record.playerId),
        [3]
    );
    assert.equal(records[0].games, 1);
});

test('field stats aggregate wins per value case-insensitively', () => {
    const stats = computeFieldStats(
        [...games, game('ffa', [win(1, { commander: 'atraxa' }), loss(2)])],
        { participantFieldKeys: ['commander'], gameFieldKeys: ['title'] }
    );

    assert.deepEqual(stats.commander[0], { value: 'Atraxa', games: 2, wins: 2, winRate: 100 });
    assert.equal(stats.title[0].value, 'Catan');
    assert.equal(stats.title[0].games, 3);
});

test('rivalry compares two players and filters out teammates', () => {
    const rivalry = computeRivalry(
        [
            ...games,
            game('teams', [
                { playerId: 1, team: 1, placement: 1, result: 'win' },
                { playerId: 2, team: 1, placement: 1, result: 'win' },
                { playerId: 3, team: 2, placement: 2, result: 'loss' },
            ]),
        ],
        1,
        2,
        { gameFieldKeys: ['title'], participantFieldKeys: ['commander'] }
    );

    assert.deepEqual([rivalry.record.games, rivalry.record.aWins, rivalry.record.bWins], [3, 2, 1]);
    assert.equal(rivalry.together.games, 1);
    assert.equal(rivalry.together.wins, 1);
    assert.deepEqual(rivalry.streak, { holder: 'a', count: 1 });
    assert.equal(rivalry.longestStreak.a, 1);
    assert.equal(rivalry.byGameValue.title[0].value, 'Catan');
    assert.equal(rivalry.aPicks.commander[0].value, 'Edgar');
    assert.equal(rivalry.timeline[0].outcome, 'a');
});

test('player insights split by shape and pod size', () => {
    const insights = computePlayerInsights(
        games.map((entry) => ({ ...entry, leaderboard: { gameType: 'mtg' } })),
        1
    );

    assert.equal(insights.byShape['1v1'].games, 3);
    assert.equal(insights.byShape.ffa.games, 1);
    assert.deepEqual(insights.byPodSize[0], {
        size: 3,
        games: 1,
        wins: 0,
        winRate: 0,
        averagePlacement: 2,
        expectedWinRate: 33.3,
    });
    assert.equal(insights.byGameType.mtg.games, 4);
    assert.equal(insights.longestLosingStreak, 2);
    assert.equal(insights.pointsTimeline.at(-1).points, 6);
});

test('rivals need a minimum number of meetings', () => {
    const picked = pickRivals([
        { playerId: 2, games: 4, wins: 1, losses: 3, draws: 0 },
        { playerId: 3, games: 3, wins: 3, losses: 0, draws: 0 },
        { playerId: 4, games: 1, wins: 0, losses: 1, draws: 0 },
    ]);

    assert.equal(picked.nemesis.playerId, 2);
    assert.equal(picked.favouriteOpponent.playerId, 3);
    assert.equal(picked.mostPlayed.playerId, 2);
});

test('leaderboard insights find rivalries and numeric averages', () => {
    const insights = computeLeaderboardInsights(
        [
            game('ffa', [win(1), loss(2), loss(3, 3)], { turns: 8 }),
            game('ffa', [win(2), loss(1)], { turns: 10 }),
        ],
        { numericKeys: ['turns'] }
    );

    assert.deepEqual(insights.numeric.turns, { average: 9, min: 8, max: 10, games: 2 });
    assert.deepEqual(
        [insights.rivalries[0].aId, insights.rivalries[0].bId, insights.rivalries[0].games],
        [1, 2, 2]
    );
    assert.equal(insights.averageTableSize, 2.5);
});

test('streak helper handles empty history', () => {
    assert.deepEqual(streakFromResults([]), { streak: null, bestWinStreak: 0 });
});

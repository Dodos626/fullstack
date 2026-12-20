const test = require('node:test');
const assert = require('node:assert/strict');
const { computeBadges } = require('../modules/scoreboard/scoreboard.badges');

let nextId = 1;
const at = (day) => new Date(Date.UTC(2026, 0, day, 19)).toISOString();
const game = (gameType, format, shape, participants, { meta = {}, day = nextId } = {}) => ({
    id: nextId++,
    shape,
    playedAt: at(day),
    meta,
    leaderboard: { gameType, format },
    participants,
});
const p = (playerId, result, extra = {}) => ({
    playerId,
    team: null,
    placement: result === 'win' ? 1 : 2,
    result,
    meta: {},
    ...extra,
});
const find = (list, id, tier) =>
    list.find((badge) => badge.id === id && (tier === undefined || badge.tier === tier));

test('first game and first win are earned on the right dates', () => {
    const games = [
        game('mtg', 'modern', '1v1', [p(1, 'loss'), p(2, 'win')], { day: 1 }),
        game('mtg', 'modern', '1v1', [p(1, 'win'), p(2, 'loss')], { day: 3 }),
    ];
    const { earned } = computeBadges(games, 1);

    assert.equal(find(earned, 'firstGame').earnedAt, at(1));
    assert.equal(find(earned, 'firstWin').earnedAt, at(3));
});

test('win streak tiers and progress towards the next tier', () => {
    const games = Array.from({ length: 4 }, (_, index) =>
        game('mtg', 'modern', '1v1', [p(1, 'win'), p(2, 'loss')], { day: 10 + index })
    );
    const { earned, next } = computeBadges(games, 1);
    const streak = find(earned, 'winStreak');

    assert.equal(streak.tier, 'bronze');
    assert.equal(streak.earnedAt, at(12));
    assert.deepEqual(find(next, 'winStreak').progress, { value: 4, target: 5 });
    assert.equal(find(next, 'winStreak').tier, 'silver');
});

test('giant slayer needs a win over the player with the most wins before the game', () => {
    const games = [
        game('mtg', 'modern', '1v1', [p(2, 'win'), p(3, 'loss')], { day: 1 }),
        game('mtg', 'modern', '1v1', [p(2, 'win'), p(3, 'loss')], { day: 2 }),
        game('mtg', 'modern', '1v1', [p(1, 'win'), p(3, 'loss')], { day: 3 }),
        game('mtg', 'modern', '1v1', [p(1, 'win'), p(2, 'loss')], { day: 4 }),
    ];
    const own = games.filter((entry) => entry.participants.some((item) => item.playerId === 1));
    const { earned } = computeBadges(own, 1, { allGames: games });

    assert.equal(find(earned, 'giantSlayer').earnedAt, at(4));
});

test('commander badges: colours, underdog and cEDH', () => {
    const colours = (list, bracket) => ({ meta: { commander: 'Atraxa', colors: list, bracket } });
    const games = [
        game('mtg', 'commander', 'ffa', [
            p(1, 'win', colours(['W', 'U', 'B'], '2')),
            p(2, 'loss', { meta: { bracket: '3' } }),
            p(3, 'loss', { meta: { bracket: '4' } }),
        ]),
        game('mtg', 'commander', 'ffa', [
            p(1, 'loss', colours(['R', 'G'], '5')),
            p(2, 'win', { meta: { bracket: '5' } }),
        ]),
        game('mtg', 'commander', 'ffa', [
            p(1, 'win', colours(['G'], '5')),
            p(2, 'loss', { meta: { bracket: '5' } }),
        ]),
    ];
    const { earned } = computeBadges(games, 1);

    assert.ok(find(earned, 'underdog'));
    assert.equal(find(earned, 'fiveColours').earnedAt, games[1].playedAt);
    assert.equal(find(earned, 'cedh').earnedAt, games[2].playedAt);
    assert.equal(find(earned, 'podWins').tier, 'bronze');
    assert.equal(find(earned, 'commanders'), undefined);
});

test('underdog is not earned when an opponent bracket is missing', () => {
    const games = [
        game('mtg', 'commander', 'ffa', [
            p(1, 'win', { meta: { bracket: '1' } }),
            p(2, 'loss', { meta: { bracket: '3' } }),
            p(3, 'loss'),
        ]),
    ];
    assert.equal(find(computeBadges(games, 1).earned, 'underdog'), undefined);
});

test('flesh and blood hero mastery and both formats', () => {
    const games = [
        ...Array.from({ length: 5 }, () =>
            game('fab', 'cc', '1v1', [p(1, 'win', { meta: { hero: 'Kano' } }), p(2, 'loss')])
        ),
        game('fab', 'blitz', '1v1', [p(1, 'win', { meta: { hero: 'Dash' } }), p(2, 'loss')]),
    ];
    const { earned } = computeBadges(games, 1);

    assert.equal(find(earned, 'heroMastery').context, 'Kano');
    assert.equal(find(earned, 'heroMastery').tier, 'bronze');
    assert.equal(find(earned, 'bothFormats').earnedAt, games.at(-1).playedAt);
    assert.equal(find(earned, 'fabFirstWin').earnedAt, games[0].playedAt);
});

test('board game high score, epic and co-op wins', () => {
    const catan = (scores) =>
        game(
            'boardgame',
            'competitive',
            'ffa',
            scores.map(([playerId, score], index) => ({
                ...p(playerId, index === 0 ? 'win' : 'loss'),
                score,
            })),
            { meta: { title: 'Catan' } }
        );
    const games = [
        catan([
            [2, 10],
            [1, 8],
        ]),
        catan([
            [2, 9],
            [1, 7],
        ]),
        catan([
            [1, 11],
            [2, 6],
        ]),
        game('boardgame', 'coop', 'coop', [p(1, 'win'), p(2, 'win')], {
            meta: { title: 'Pandemic' },
        }),
        game('boardgame', 'competitive', 'ffa', [p(1, 'win'), p(2, 'loss')], {
            meta: { title: 'Twilight Imperium (4th Edition)', durationMinutes: 120 },
        }),
    ];
    const { earned } = computeBadges(games, 1);

    assert.equal(find(earned, 'highScore').earnedAt, games[2].playedAt);
    assert.equal(find(earned, 'highScore').context, 'Catan');
    assert.ok(find(earned, 'coopVictory'));
    assert.equal(find(earned, 'epicWin').earnedAt, games[4].playedAt);
});

test('next only lists badges for groups the player has played', () => {
    const games = [game('fab', 'cc', '1v1', [p(1, 'loss'), p(2, 'win')])];
    const { next, groups } = computeBadges(games, 1);

    assert.deepEqual(groups, ['general', 'fab']);
    assert.ok(next.every((badge) => ['general', 'fab'].includes(badge.group)));
    assert.ok(next.length <= 6);
});

test('history entries point at the game that earned them', () => {
    const games = [game('mtg', 'modern', '1v1', [p(1, 'win'), p(2, 'loss')], { day: 1 })];
    const { history } = computeBadges(games, 1);

    assert.equal(find(history, 'firstWin').gameId, games[0].id);
});

test('commander win from the last seat of the pod', () => {
    const seated = (seat) => ({ meta: { seat } });
    const games = [
        game('mtg', 'commander', 'ffa', [
            p(1, 'win', seated(3)),
            p(2, 'loss', seated(1)),
            p(3, 'loss', seated(2)),
            p(4, 'loss', seated(4)),
        ]),
        game('mtg', 'commander', 'ffa', [
            p(1, 'win', seated(4)),
            p(2, 'loss', seated(1)),
            p(3, 'loss', seated(2)),
            p(4, 'loss', seated(3)),
        ]),
    ];
    const { earned } = computeBadges(games, 1);

    assert.equal(find(earned, 'lastSeat').earnedAt, games[1].playedAt);
});

test('catan road and army, landslide; TI4 and Dune wins', () => {
    const catan = (mine, theirs, meta = {}) =>
        game('catan', 'standard', 'ffa', [
            { ...p(1, 'win', { meta }), score: mine },
            { ...p(2, 'loss'), score: theirs },
        ]);
    const games = [
        catan(10, 9, { longestRoad: true }),
        catan(10, 8, { longestRoad: true, largestArmy: true }),
        catan(12, 9),
        game('ti4', 'standard', 'ffa', [p(1, 'win'), p(2, 'loss')]),
        ...['Paul Atreides', 'Feyd-Rautha', 'Paul Atreides', 'Gurney Halleck'].map((leader) =>
            game('dune', 'uprising', 'ffa', [p(1, 'win', { meta: { leader } }), p(2, 'loss')])
        ),
        game('dune', 'uprising', 'teams', [p(1, 'win', { team: 1 }), p(2, 'loss', { team: 2 })]),
    ];
    const { earned, groups } = computeBadges(games, 1);

    assert.equal(find(earned, 'roadAndArmy').earnedAt, games[1].playedAt);
    assert.equal(find(earned, 'landslide').earnedAt, games[2].playedAt);
    assert.equal(find(earned, 'ti4Wins').tier, 'bronze');
    assert.equal(find(earned, 'duneLeaders').earnedAt, games[7].playedAt);
    assert.ok(find(earned, 'duneTeamWin'));
    assert.deepEqual(groups, ['general', 'boardgame']);
});

test('game-specific badges are only up next for games the player plays', () => {
    const games = [game('catan', 'standard', 'ffa', [p(1, 'loss'), p(2, 'win')])];
    const { next } = computeBadges(games, 1);

    assert.ok(next.every((badge) => !['ti4Wins', 'duneLeaders'].includes(badge.id)));
});

test('tournament badges: first event, champion tiers, top cut and unbeaten Swiss', () => {
    const event = (id, day, extra) => ({
        id,
        name: `Event ${id}`,
        finishedAt: at(day),
        entrants: [1, 2],
        championId: null,
        cut: [],
        unbeaten: [],
        ...extra,
    });
    const tournaments = [
        event(1, 2, { cut: [1, 2], championId: 2 }),
        event(2, 4, { championId: 1, unbeaten: [1] }),
        event(3, 6, { championId: 1 }),
        event(4, 8, { championId: 1, cut: [1] }),
        event(5, 9, { entrants: [2], championId: 2 }),
    ];
    const games = [game('mtg', 'modern', '1v1', [p(1, 'win'), p(2, 'loss')], { day: 1 })];
    const { earned, history, groups } = computeBadges(games, 1, { tournaments });

    assert.equal(find(earned, 'firstTournament').earnedAt, at(2));
    assert.equal(find(earned, 'topCut').earnedAt, at(2));
    assert.equal(find(earned, 'unbeatenSwiss').earnedAt, at(4));
    assert.equal(find(earned, 'champion').tier, 'silver');
    assert.equal(find(earned, 'champion').context, 'Event 4');
    assert.equal(find(history, 'champion', 'bronze').tournamentId, 2);
    assert.ok(groups.includes('tournament'));
});

test('tournamentResult reads the champion, the cut and unbeaten Swiss players', () => {
    const { tournamentResult } = require('../modules/scoreboard/scoreboard.badges');
    const row = (playerId, rank, wins, losses, games, byes = 0) => ({
        playerId,
        rank,
        wins,
        losses,
        games,
        byes,
    });
    const table = (ids) => ({ participants: ids.map((playerId) => ({ playerId })) });
    const detail = {
        tournament: { id: 7, name: 'Cup', finishedAt: at(3) },
        structure: { structure: 'swiss' },
        bracket: { championId: 2 },
        standings: [row(1, 1, 3, 0, 3), row(2, 2, 2, 1, 3), row(3, 3, 1, 2, 3), row(4, 4, 0, 3, 3)],
        rounds: [
            { round: 1, phase: 'swiss', games: [table([1, 2]), table([3, 4])] },
            { round: 4, phase: 'cut', games: [table([1, 2])], byes: [] },
        ],
    };
    const result = tournamentResult(detail);

    assert.equal(result.championId, 2);
    assert.deepEqual(result.cut.sort(), [1, 2]);
    assert.deepEqual(result.unbeaten, [1]);
    assert.deepEqual(result.entrants.sort(), [1, 2, 3, 4]);

    const noCut = tournamentResult({ ...detail, rounds: detail.rounds.slice(0, 1) });
    assert.equal(noCut.championId, 1);
    assert.deepEqual(noCut.cut, []);
});

test('tournamentResult leaves out dropped players and tied leaders', () => {
    const { tournamentResult } = require('../modules/scoreboard/scoreboard.badges');
    const row = (playerId, rank, losses, extra = {}) => ({
        playerId,
        rank,
        wins: 3 - losses,
        losses,
        games: 3,
        byes: 0,
        ...extra,
    });
    const detail = {
        tournament: { id: 8, name: 'Open', finishedAt: at(5) },
        structure: { structure: 'swiss' },
        bracket: null,
        entrants: [{ id: 2, dropped: true }],
        standings: [row(1, 1, 0), row(2, 1, 0), row(3, 3, 2), row(4, 4, 3, { dropped: true })],
        rounds: [],
    };
    const result = tournamentResult(detail);

    assert.deepEqual(result.unbeaten, [1]);
    assert.equal(result.championId, null);
    assert.equal(
        tournamentResult({ ...detail, bracket: { championId: 1 } }).championId,
        1,
        'a bracket champion still counts'
    );
    assert.equal(
        tournamentResult({ ...detail, standings: [row(1, 1, 0), row(2, 2, 1)] }).championId,
        1
    );
});

test('badges are the same for every viewer; hidden sources are only left out', () => {
    // Player 2 leads on a hidden leaderboard (game 1 and 2); player 1 beats them on a visible one.
    const hidden = (day) => ({
        ...game('mtg', 'modern', '1v1', [p(2, 'win'), p(3, 'loss')], { day }),
        leaderboardId: 9,
    });
    const games = [
        hidden(1),
        hidden(2),
        {
            ...game('mtg', 'modern', '1v1', [p(1, 'win'), p(2, 'loss')], { day: 3 }),
            leaderboardId: 1,
        },
    ];
    const board = new Map(games.map((entry) => [entry.id, entry.leaderboardId]));
    const own = games.filter((entry) => entry.participants.some((item) => item.playerId === 1));
    const everyone = computeBadges(own, 1, { allGames: games });
    const visitor = computeBadges(own, 1, {
        allGames: games,
        isVisible: ({ gameId }) => board.get(gameId) !== 9,
    });

    assert.equal(find(visitor.earned, 'giantSlayer').earnedAt, at(3));
    assert.deepEqual(visitor.earned, everyone.earned);

    const ownHidden = computeBadges([hidden(4)], 2, {
        isVisible: () => false,
    });
    assert.equal(ownHidden.earned.length, 0);
    assert.equal(ownHidden.history.length, 0);
    assert.equal(find(ownHidden.next, 'firstGame'), undefined);
});

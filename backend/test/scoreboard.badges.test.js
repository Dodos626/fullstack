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

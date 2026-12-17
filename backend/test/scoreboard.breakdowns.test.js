const test = require('node:test');
const assert = require('node:assert/strict');
const { computeBreakdowns } = require('../modules/scoreboard/scoreboard.stats');
const { bracketTemplate } = require('../modules/scoreboard/scoreboard.tournament');

let id = 1;
const game = (shape, participants, meta = {}) => ({ id: id++, shape, meta, participants });
const p = (playerId, result, placement, meta = {}, score) => ({
    playerId,
    result,
    placement,
    meta,
    score,
});

test('breakdowns: commander win rate against an even pod, seats and table sizes', () => {
    const games = [
        game('ffa', [
            p(1, 'win', 1, { commander: 'Kinnan', seat: 1 }),
            p(2, 'loss', 2, { commander: 'Tymna', seat: 2 }),
            p(3, 'loss', 3, { commander: 'Najeela', seat: 3 }),
            p(4, 'loss', 4, { commander: 'Kraum', seat: 4 }),
        ]),
        game('ffa', [
            p(1, 'win', 1, { commander: 'kinnan', seat: 2 }),
            p(2, 'loss', 2, { commander: 'Tymna', seat: 1 }),
            p(3, 'loss', 3, { commander: 'Najeela', seat: 3 }),
        ]),
    ];
    const result = computeBreakdowns(games, { participantFieldKeys: ['commander'] });
    const kinnan = result.fields.commander.find((entry) => entry.value === 'Kinnan');
    assert.equal(kinnan.games, 2);
    assert.equal(kinnan.winRate, 100);
    // Even share: 1/4 and 1/3 → 29.2 %.
    assert.equal(kinnan.expectedWinRate, 29.2);
    assert.equal(kinnan.edge, 70.8);
    assert.equal(kinnan.averagePlacement, 1);
    assert.deepEqual(
        result.seats.map((entry) => [entry.value, entry.games, entry.wins]),
        [
            ['1', 2, 1],
            ['2', 2, 1],
            ['3', 2, 0],
            ['4', 1, 0],
        ]
    );
    assert.deepEqual(
        result.tableSizes.map((entry) => [entry.value, entry.games]),
        [
            ['3', 3],
            ['4', 4],
        ]
    );
    const picks = result.players.find((row) => row.playerId === 1).picks.commander;
    assert.equal(picks.mostPlayed.value, 'Kinnan');
    assert.equal(picks.distinct, 1);
});

test('breakdowns: 1v1 matchups from both sides and colour identities', () => {
    const games = [
        game('1v1', [
            p(1, 'win', 1, { deck: 'Burn', colors: ['R'] }),
            p(2, 'loss', 2, { deck: 'Control', colors: ['U', 'W'] }),
        ]),
        game('1v1', [
            p(1, 'draw', 1, { deck: 'Burn', colors: ['R'] }),
            p(2, 'draw', 1, { deck: 'Control', colors: ['W', 'U'] }),
        ]),
    ];
    const result = computeBreakdowns(games, { participantFieldKeys: ['deck', 'colors'] });
    const burn = result.matchups.deck.find((entry) => entry.value === 'Burn');
    assert.deepEqual([burn.opponent, burn.wins, burn.draws, burn.losses], ['Control', 1, 1, 0]);
    const control = result.matchups.deck.find((entry) => entry.value === 'Control');
    assert.deepEqual([control.wins, control.losses], [0, 1]);
    assert.deepEqual(result.identities.map((entry) => entry.value).sort(), ['R', 'WU']);
    assert.equal(result.matchups.colors[0].opponent.length > 0, true);
});

test('bracket template: Swiss top 8, Commander top 10 and board game semifinal tables', () => {
    const top8 = bracketTemplate({ structure: 'swiss', cut: 8 });
    assert.equal(top8.length, 3);
    assert.deepEqual(
        top8[0].tables.map((table) => table.map((slot) => slot.seed)),
        [
            [1, 8],
            [4, 5],
            [2, 7],
            [3, 6],
        ]
    );
    assert.deepEqual(top8[2].tables, [[{ from: 0 }, { from: 1 }]]);

    const top10 = bracketTemplate({ structure: 'pods', cut: 10 });
    assert.deepEqual(top10[0].waiting, [{ seed: 1 }, { seed: 2 }]);
    assert.deepEqual(top10[1].tables[0], [{ seed: 1 }, { seed: 2 }, { from: 0 }, { from: 1 }]);

    assert.equal(bracketTemplate({ structure: 'pods', cut: 4 }).length, 1);
    assert.equal(bracketTemplate({ structure: 'tables', cut: 8, table: { size: 4 } }).length, 2);
    assert.deepEqual(bracketTemplate({ structure: 'swiss', cut: 0 }), []);
});

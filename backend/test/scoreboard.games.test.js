const test = require('node:test');
const assert = require('node:assert/strict');
const { getGame, getFormat, listGames, parseMeta, SHAPES } = require('../modules/scoreboard/games');
const { slugify } = require('../modules/scoreboard/scoreboard.slug');

test('every registered format uses known shapes and default points', () => {
    for (const game of listGames()) {
        assert.ok(game.formats.length > 0, `${game.id} has formats`);

        for (const format of game.formats) {
            assert.ok(format.shapes.includes(format.defaultShape), `${game.id}/${format.id}`);
            assert.ok(format.shapes.every((shape) => SHAPES.includes(shape)));
            assert.equal(typeof format.points.win, 'number');
        }
    }
});

test('commander participants accept a commander but not a deck', () => {
    const { participantFields } = getGame('mtg');
    const { meta, errors } = parseMeta(participantFields, 'commander', {
        commander: '  Atraxa, Praetors\u2019 Voice ',
        deck: 'ignored',
        colors: ['W', 'U', 'U'],
    });

    assert.deepEqual(errors, []);
    assert.deepEqual(meta, { commander: 'Atraxa, Praetors\u2019 Voice', colors: ['W', 'U'] });
});

test('invalid select values are reported', () => {
    const { participantFields } = getGame('mtg');
    const { errors } = parseMeta(participantFields, 'modern', { colors: ['P'] });

    assert.deepEqual(errors, ['colors is invalid']);
});

test('board game titles are required on completed games', () => {
    const { gameFields } = getGame('boardgame');

    assert.deepEqual(parseMeta(gameFields, 'competitive', {}, { requireValues: true }).errors, [
        'title is required',
    ]);
    assert.deepEqual(parseMeta(gameFields, 'competitive', { title: 'Catan' }).meta, {
        title: 'Catan',
    });
});

test('format lookup returns null for unknown values', () => {
    assert.equal(getFormat('mtg', 'nope'), null);
    assert.equal(getFormat('nope', 'commander'), null);
    assert.equal(getFormat('mtg', 'commander').defaultShape, 'ffa');
});

test('slugify transliterates Greek names', () => {
    assert.equal(slugify('Λέσχη Φίλων Φανταστικού'), 'leschi-filon-fantastikou');
    assert.equal(slugify('  MTG: Commander!! '), 'mtg-commander');
});

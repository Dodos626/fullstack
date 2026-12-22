const test = require('node:test');
const assert = require('node:assert/strict');
const { getGame, getFormat, parseMeta } = require('../modules/scoreboard/games');
const boardgames = require('../modules/scoreboard/games/catalog/boardgames');
const heroes = require('../modules/scoreboard/games/catalog/fab-heroes');
const { searchFabHeroes } = require('../modules/scoreboard/services/cards.service');

test('board game catalog entries are unique and well formed', () => {
    const ids = new Set();
    for (const game of boardgames) {
        assert.ok(!ids.has(game.id), `duplicate ${game.id}`);
        ids.add(game.id);
        assert.ok(['ffa', '1v1', 'teams', 'coop'].includes(game.shape), game.id);
        assert.ok(game.minPlayers <= game.maxPlayers, game.id);
        if (game.factions) {
            assert.ok(game.factionLabel?.en && game.factionLabel?.el, game.id);
        }
    }
    // These have their own game types now.
    assert.ok(!boardgames.some((game) => game.name === 'Catan'));
    assert.ok(!boardgames.some((game) => game.name.startsWith('Twilight Imperium')));
    assert.ok(!boardgames.some((game) => game.name.startsWith('Dune: Imperium')));
});

test('flesh and blood formats and hero search', () => {
    assert.ok(getFormat('fab', 'cc'));
    assert.ok(getFormat('fab', 'blitz'));
    assert.ok(heroes.length > 100);

    const cc = searchFabHeroes('', 'cc');
    const blitz = searchFabHeroes('', 'blitz');
    assert.ok(cc.every((hero) => hero.cc));
    assert.ok(blitz.every((hero) => hero.blitz));
    assert.deepEqual(
        searchFabHeroes('dorinthea iron', 'cc').map((hero) => hero.name),
        ['Dorinthea Ironsong']
    );
});

test('every hero has a starting life for the life counter', () => {
    assert.ok(heroes.every((hero) => Number.isInteger(hero.health) && hero.health > 0));
    const byName = (name) => heroes.find((hero) => hero.name === name);
    assert.equal(byName('Dorinthea Ironsong').health, 40);
    assert.equal(byName('Kano').health, 15);
    assert.ok(searchFabHeroes('kano', 'blitz').every((hero) => 'health' in hero));
});

test('life counter defaults: Commander 40 with four seats, other Magic 20, FaB by format', () => {
    assert.deepEqual(getFormat('mtg', 'commander').life, { start: 40, seats: 4 });
    assert.deepEqual(getFormat('mtg', 'duel').life, { start: 20, seats: 2 });
    assert.equal(getFormat('mtg', 'two-headed-giant').life, undefined);
    assert.deepEqual(getFormat('fab', 'cc').life, { start: 40, seats: 2, fromHero: true });
    assert.deepEqual(getFormat('fab', 'blitz').life, { start: 20, seats: 2, fromHero: true });
});

test('card fields accept names and commander brackets validate', () => {
    const mtg = getGame('mtg');
    const { meta, errors } = parseMeta(mtg.participantFields, 'commander', {
        commander: 'Krenko, Mob Boss',
        partner: '',
        bracket: '3',
        colors: ['R'],
    });
    assert.deepEqual(errors, []);
    assert.deepEqual(meta, { commander: 'Krenko, Mob Boss', bracket: '3', colors: ['R'] });

    const bad = parseMeta(mtg.participantFields, 'commander', { bracket: '9' });
    assert.deepEqual(bad.errors, ['bracket is invalid']);
});

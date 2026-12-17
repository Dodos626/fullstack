const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getGame,
    getFormat,
    listGames,
    parseMeta,
    exclusiveErrors,
} = require('../modules/scoreboard/games');
const {
    normalizeResults,
    placeByScore,
    validateLineup,
} = require('../modules/scoreboard/scoreboard.results');
const { leaderboardUpdateSchema } = require('../modules/scoreboard/scoreboard.schemas');

const players = (scores, extra = () => ({})) =>
    scores.map((score, index) => ({ playerId: index + 1, score, ...extra(index) }));

const decide = (gameType, formatId, shape, participants) => {
    const format = getFormat(gameType, formatId);
    return normalizeResults(shape, placeByScore(shape, participants, format.scored), { format });
};

test('new game types are registered with their own scoring', () => {
    const ids = listGames().map((game) => game.id);
    assert.deepEqual(ids, ['mtg', 'fab', 'ti4', 'dune', 'catan', 'boardgame']);
    assert.equal(getFormat('ti4', 'standard').scored.ties, 'tiebreak');
    assert.equal(getFormat('dune', 'uprising').scored.ties, 'tiebreak');
    assert.equal(getFormat('catan', 'standard').scored.ties, 'shared');
});

test('magic offers 1v1 and commander for new leaderboards', () => {
    const offered = getGame('mtg')
        .formats.filter((format) => !format.legacy)
        .map((format) => format.id);
    assert.deepEqual(offered, ['duel', 'commander']);

    const duel = parseMeta(getGame('mtg').participantFields, 'duel', {
        colors: ['U', 'R'],
        deck: 'Izzet Phoenix',
        commander: 'ignored',
    });
    assert.deepEqual(duel.meta, { colors: ['U', 'R'], deck: 'Izzet Phoenix' });
});

test('the game and format cannot change after creation', () => {
    const parsed = leaderboardUpdateSchema.parse({ name: 'New name', format: 'modern' });
    assert.equal(parsed.format, undefined);
});

test('catan orders by victory points and lets ties share a place', () => {
    const result = decide('catan', 'standard', 'ffa', players([10, 8, 8, 5]));
    assert.deepEqual(
        result.map((entry) => [entry.placement, entry.result]),
        [
            [1, 'win'],
            [2, 'loss'],
            [2, 'loss'],
            [4, 'loss'],
        ]
    );

    const shared = decide('catan', 'standard', 'ffa', players([10, 10, 7]));
    assert.deepEqual(
        shared.map((entry) => entry.result),
        ['draw', 'draw', 'loss']
    );
});

test('twilight imperium needs a tiebreak order for equal points', () => {
    const format = getFormat('ti4', 'standard');
    assert.throws(() => placeByScore('ffa', players([10, 10, 6]), format.scored), /tiebreak/);
    assert.throws(
        () =>
            placeByScore(
                'ffa',
                players([10, 10, 6], (index) => ({ placement: [1, 1, 3][index] })),
                format.scored
            ),
        /no ties/
    );
    assert.throws(
        () =>
            placeByScore(
                'ffa',
                players([10, 10, 6], (index) => ({ placement: [1, 3, 2][index] })),
                format.scored
            ),
        /does not match/
    );

    // Only the tied players need an order.
    const partial = placeByScore(
        'ffa',
        players([10, 10, 6], (index) => ({ placement: [2, 1, null][index] })),
        format.scored
    );
    assert.deepEqual(
        partial.map((entry) => entry.placement),
        [2, 1, 3]
    );

    const result = decide(
        'ti4',
        'standard',
        'ffa',
        players([10, 10, 6], (index) => ({ placement: [2, 1, 3][index] }))
    );
    assert.deepEqual(
        result.map((entry) => [entry.placement, entry.result]),
        [
            [2, 'loss'],
            [1, 'win'],
            [3, 'loss'],
        ]
    );
});

test('every player needs points in scored games', () => {
    assert.throws(
        () => placeByScore('ffa', players([10, null, 4]), getFormat('catan', 'standard').scored),
        /points of every player/
    );
});

test('uprising team mode adds up team points and needs two teams of three', () => {
    const team = (index) => ({ team: index < 3 ? 1 : 2 });
    const result = decide('dune', 'uprising', 'teams', players([4, 3, 2, 5, 3, 3], team));
    assert.deepEqual(
        result.map((entry) => entry.result),
        ['loss', 'loss', 'loss', 'win', 'win', 'win']
    );

    const format = getFormat('dune', 'uprising');
    assert.throws(
        () =>
            validateLineup(
                'teams',
                players([1, 1, 1, 1], (index) => ({ team: (index % 2) + 1 })),
                format
            ),
        /needs 6 players/
    );
    assert.throws(
        () =>
            validateLineup(
                'teams',
                players([1, 1, 1, 1, 1, 1], (index) => ({ team: index < 2 ? 1 : 2 })),
                format
            ),
        /2 teams of 3/
    );
    assert.throws(() => validateLineup('ffa', players([1, 1, 1, 1, 1]), format), /2-4 players/);
});

test('factions are limited to the chosen expansions', () => {
    const { participantFields } = getGame('ti4');
    const base = parseMeta(
        participantFields,
        'standard',
        { faction: 'The Nomad' },
        { context: { expansions: [] } }
    );
    assert.deepEqual(base.errors, ['faction needs an expansion that is not selected']);

    const pok = parseMeta(
        participantFields,
        'standard',
        { faction: 'The Nomad' },
        { context: { expansions: ['pok'] } }
    );
    assert.deepEqual(pok.meta, { faction: 'The Nomad' });

    const dune = getGame('dune');
    const leaders = (format) =>
        dune.participantFields.find(
            (field) => field.key === 'leader' && field.formats[0] === format
        ).options;
    assert.equal(leaders('imperium').length, 14);
    assert.equal(leaders('uprising').length, 19);
    assert.equal(getGame('ti4').participantFields[0].options.length, 30);
});

test('longest road and largest army are held by one player at most', () => {
    const { participantFields } = getGame('catan');
    const parsed = parseMeta(participantFields, 'standard', {
        longestRoad: true,
        largestArmy: false,
    });
    assert.deepEqual(parsed.meta, { longestRoad: true });

    assert.deepEqual(
        exclusiveErrors(participantFields, 'standard', [
            { longestRoad: true },
            { longestRoad: true },
            { largestArmy: true },
        ]),
        ['Only one player can hold Longest Road']
    );
    assert.deepEqual(
        exclusiveErrors(participantFields, 'standard', [
            { longestRoad: true },
            { largestArmy: true },
        ]),
        []
    );
});

test('a leaderboard records only its own game type, except generic board games', () => {
    const { shapesFor } = require('../modules/scoreboard/games');
    const lb = (gameType, format, defaultShape) => ({ gameType, format, defaultShape });

    assert.deepEqual(shapesFor(lb('mtg', 'commander', 'ffa')), ['ffa']);
    assert.deepEqual(shapesFor(lb('mtg', 'duel', '1v1')), ['1v1']);
    assert.deepEqual(shapesFor(lb('fab', 'cc', '1v1')), ['1v1']);
    assert.deepEqual(shapesFor(lb('catan', 'standard', 'ffa')), ['ffa']);
    // Uprising keeps both of its modes; generic board games pick per game.
    assert.deepEqual(shapesFor(lb('dune', 'uprising', 'ffa')), ['ffa', 'teams']);
    assert.deepEqual(shapesFor(lb('boardgame', 'competitive', 'ffa')), [
        'ffa',
        '1v1',
        'teams',
        'coop',
    ]);
    // A default shape the format no longer has falls back to the format's own.
    assert.deepEqual(shapesFor(lb('mtg', 'commander', 'coop')), ['ffa']);
});

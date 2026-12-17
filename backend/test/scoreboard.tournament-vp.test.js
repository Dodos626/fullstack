const test = require('node:test');
const assert = require('node:assert/strict');
const {
    tableSizes,
    computeTournamentStandings,
    buildRecords,
    pairPods,
    cutWinners,
} = require('../modules/scoreboard/scoreboard.tournament');
const {
    getFormat,
    tournamentKindsFor,
    tournamentRulesFor,
} = require('../modules/scoreboard/games');

const entrants = (n) => Array.from({ length: n }, (_, index) => ({ playerId: index + 1 }));

// A finished board game table: [playerId, vp] in finishing order; equal VP share a place.
let nextId = 1;
const table = (round, results) => {
    const scores = results.map(([, vp]) => vp);
    return {
        id: nextId++,
        round,
        shape: 'ffa',
        participants: results.map(([playerId, score]) => {
            const placement = 1 + scores.filter((other) => other > score).length;
            const firsts = scores.filter((other) => other === Math.max(...scores)).length;
            return {
                playerId,
                score,
                placement,
                result: placement > 1 ? 'loss' : firsts > 1 ? 'draw' : 'win',
            };
        }),
    };
};

test('board game tables fill evenly up to the game size', () => {
    assert.deepEqual(tableSizes(19, { size: 6, min: 3 }), [5, 5, 5, 4]);
    assert.deepEqual(tableSizes(12, { size: 6, min: 3 }), [6, 6]);
    assert.deepEqual(tableSizes(7, { size: 6, min: 3 }), [4, 3]);
    assert.deepEqual(tableSizes(10, { size: 4, min: 3 }), [4, 3, 3]);
    // Uprising 3v3: only full tables of six; the rest get a bye.
    assert.deepEqual(tableSizes(14, { size: 6, fixed: true }), [6, 6]);
    for (let n = 3; n <= 40; n += 1) {
        const sizes = tableSizes(n, { size: 6, min: 3 });
        assert.equal(
            sizes.reduce((sum, size) => sum + size, 0),
            n
        );
        assert.ok(
            sizes.every((size) => size >= 3 && size <= 6),
            `n=${n}`
        );
    }
});

test('VP scoring ranks by placement points, then total VP and VP share', () => {
    const games = [
        table(1, [
            [1, 10],
            [2, 8],
            [3, 6],
            [4, 5],
        ]),
        table(2, [
            [2, 10],
            [1, 9],
            [4, 7],
            [3, 4],
        ]),
    ];
    const rows = computeTournamentStandings(entrants(4), games, {
        scoring: 'vp',
        points: { placement: [1, 0, 0, 0], win: 1, bye: 1 },
    });
    // Catan rules: one win each for 1 and 2, then total VP (19 vs 18).
    assert.deepEqual(
        rows.map((row) => [row.playerId, row.points, row.totalVp]),
        [
            [1, 1, 19],
            [2, 1, 18],
            [4, 0, 12],
            [3, 0, 10],
        ]
    );
    assert.equal(rows[0].tiebreak, 'vp');
});

test('VP share counts a dummy fourth player at three-player tables', () => {
    const records = buildRecords(
        entrants(3),
        [
            table(1, [
                [1, 10],
                [2, 8],
                [3, 7],
            ]),
        ],
        { scoring: 'vp' }
    );
    // Dummy score is round(25 / 3) = 8, so the table total is 33.
    assert.equal(records.get(1).vpShare, 10 / 33);
});

test('tied places split their placement points', () => {
    const rows = computeTournamentStandings(
        entrants(4),
        [
            table(1, [
                [1, 10],
                [2, 10],
                [3, 6],
                [4, 2],
            ]),
        ],
        { scoring: 'vp', points: { placement: [5, 3, 2, 1] } }
    );
    assert.deepEqual(
        rows.map((row) => [row.playerId, row.points]),
        [
            [1, 4],
            [2, 4],
            [3, 2],
            [4, 1],
        ]
    );
});

test('table pairing seats the game size and avoids repeat opponents', () => {
    const records = buildRecords(entrants(12), [], { scoring: 'vp' });
    const first = pairPods(records, { round: 1, seed: 7, table: { size: 6, min: 3 } });
    assert.deepEqual(
        first.tables.map((pod) => pod.length),
        [6, 6]
    );

    const fixed = pairPods(buildRecords(entrants(14), [], { scoring: 'vp' }), {
        round: 1,
        seed: 3,
        table: { size: 6, fixed: true },
    });
    assert.deepEqual(
        fixed.tables.map((pod) => pod.length),
        [6, 6]
    );
    assert.equal(fixed.byes.length, 2);
});

test('each game offers its own tournament types and rules', () => {
    const kinds = (gameType, format) => tournamentKindsFor(gameType, format).map((kind) => kind.id);
    assert.deepEqual(kinds('mtg', 'commander'), ['cedh', 'commander-night', 'commander-league']);
    assert.deepEqual(kinds('mtg', 'duel'), [
        'constructed',
        'fnm',
        'draft',
        'sealed',
        'round-robin',
        'single-elim',
        'double-elim',
        'league',
    ]);
    assert.deepEqual(kinds('catan', 'standard'), ['tournament', 'game-night', 'league']);

    assert.deepEqual(tournamentRulesFor('catan', 'standard'), {
        structures: ['tables', 'manual'],
        scoring: ['vp'],
        shapes: ['ffa'],
    });
    assert.deepEqual(tournamentRulesFor('dune', 'uprising').shapes, ['ffa', 'teams']);
    assert.deepEqual(tournamentRulesFor('fab', 'cc'), {
        structures: ['swiss', 'roundrobin', 'elimination', 'double', 'manual'],
        scoring: ['fab'],
        shapes: [],
    });
    // Magic: Commander plays pods, 1v1 plays Swiss or draft.
    assert.deepEqual(tournamentRulesFor('mtg', 'commander').structures, ['pods', 'manual']);
    assert.deepEqual(tournamentRulesFor('mtg', 'commander').scoring, ['cedh', 'placement']);
    assert.deepEqual(tournamentRulesFor('mtg', 'duel').structures, [
        'swiss',
        'draft',
        'roundrobin',
        'elimination',
        'double',
        'manual',
    ]);
    assert.equal(getFormat('ti4', 'standard').tournament.table.ffa.size, 6);
});

test('uprising teams share their place and a bye is not a win', () => {
    const game = {
        id: 900,
        round: 1,
        shape: 'teams',
        participants: [1, 2, 3, 4, 5, 6].map((playerId) => ({
            playerId,
            team: playerId <= 3 ? 1 : 2,
            placement: playerId <= 3 ? 1 : 2,
            result: playerId <= 3 ? 'win' : 'loss',
            score: 3,
        })),
    };
    const rows = computeTournamentStandings(entrants(7), [game], {
        scoring: 'vp',
        points: { placement: [5, 3, 2, 1], win: 5, bye: 3 },
        byes: { 1: [7] },
    });
    const byId = new Map(rows.map((row) => [row.playerId, row]));
    assert.equal(byId.get(1).points, 5);
    assert.equal(byId.get(4).points, 3);
    assert.equal(byId.get(7).points, 3);
    assert.equal(byId.get(7).wins, 0);
});

test('a shared first place at a final table goes to the most VP, then the higher seed', () => {
    const final = table(9, [
        [3, 10],
        [1, 10],
        [2, 8],
        [4, 5],
    ]);
    final.status = 'completed';
    assert.deepEqual(cutWinners([[1, 2, 3, 4]], [final]), [1]);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { reportProblem, reportPayload } = require('../modules/scoreboard/scoreboard.report');

const table = (meta = {}) => ({
    tournamentId: 5,
    round: 2,
    tableNumber: 3,
    shape: '1v1',
    status: 'pending',
    playedAt: '2026-12-17T18:00:00.000Z',
    notes: null,
    meta,
    participants: [
        { playerId: 1, meta: {} },
        { playerId: 2, meta: {} },
    ],
});
const live = { status: 'live' };
const reported = (by = 1) => table({ report: { payload: {}, reportedBy: by } });
const status = (problem) => problem?.[0] ?? null;

test('players at the table and the organiser may report; others may not', () => {
    assert.equal(reportProblem('report', { game: table(), tournament: live, playerId: 1 }), null);
    assert.equal(reportProblem('report', { game: table(), tournament: live, playerId: 2 }), null);
    assert.equal(
        reportProblem('report', {
            game: table(),
            tournament: live,
            playerId: null,
            organiser: true,
        }),
        null
    );
    assert.equal(
        status(reportProblem('report', { game: table(), tournament: live, playerId: 9 })),
        403
    );
    assert.equal(
        status(reportProblem('report', { game: table(), tournament: live, playerId: null })),
        403
    );
});

test('a new report may replace an earlier one, by anyone at the table', () => {
    assert.equal(
        reportProblem('report', { game: reported(1), tournament: live, playerId: 1 }),
        null
    );
    assert.equal(
        reportProblem('report', { game: reported(1), tournament: live, playerId: 2 }),
        null
    );
});

test('only another player at the table confirms or disputes', () => {
    for (const action of ['confirm', 'dispute']) {
        assert.equal(
            reportProblem(action, { game: reported(1), tournament: live, playerId: 2 }),
            null
        );
        assert.equal(
            status(reportProblem(action, { game: reported(1), tournament: live, playerId: 1 })),
            403
        );
        assert.equal(
            status(reportProblem(action, { game: reported(1), tournament: live, playerId: 7 })),
            403
        );
        // The organiser may settle it, even when they reported it.
        assert.equal(
            reportProblem(action, {
                game: reported(1),
                tournament: live,
                playerId: 1,
                organiser: true,
            }),
            null
        );
    }
});

test('nothing to confirm before a report', () => {
    assert.equal(
        status(reportProblem('confirm', { game: table(), tournament: live, playerId: 2 })),
        409
    );
    assert.equal(
        status(reportProblem('dispute', { game: table(), tournament: live, playerId: 2 })),
        409
    );
});

test('finished events, completed tables and casual games cannot be reported', () => {
    assert.equal(
        status(
            reportProblem('report', {
                game: table(),
                tournament: { status: 'finished' },
                playerId: 1,
            })
        ),
        409
    );
    assert.equal(
        status(
            reportProblem('confirm', {
                game: { ...reported(1), status: 'completed' },
                tournament: live,
                playerId: 2,
            })
        ),
        409
    );
    assert.equal(
        status(reportProblem('report', { game: { ...table(), tournamentId: null }, playerId: 1 })),
        400
    );
});

test('a report keeps the table, round and seats and only takes the result', () => {
    const game = {
        ...table(),
        shape: 'ffa',
        participants: [
            { playerId: 1, meta: { seat: 2 } },
            { playerId: 2, meta: { seat: 1 } },
            { playerId: 3, meta: { seat: 3 } },
        ],
    };
    const payload = reportPayload(game, {
        shape: 'ffa',
        meta: { turns: 9 },
        participants: [
            { playerId: 2, placement: 1, meta: { seat: 3, commander: 'Atraxa' } },
            { playerId: 1, placement: 2, meta: {} },
            { playerId: 3, placement: 3 },
        ],
    });
    assert.equal(payload.status, 'completed');
    assert.equal(payload.round, 2);
    assert.equal(payload.tableNumber, 3);
    assert.deepEqual(
        payload.participants.map((entry) => [entry.playerId, entry.meta]),
        [
            [2, { seat: 1, commander: 'Atraxa' }],
            [1, { seat: 2 }],
            [3, { seat: 3 }],
        ]
    );
});

test('a report must list exactly the players at the table', () => {
    const base = { shape: '1v1', meta: {} };
    assert.throws(() =>
        reportPayload(table(), { ...base, participants: [{ playerId: 1 }, { playerId: 9 }] })
    );
    assert.throws(() => reportPayload(table(), { ...base, participants: [{ playerId: 1 }] }));
    assert.throws(() =>
        reportPayload(table(), { ...base, participants: [{ playerId: 1 }, { playerId: 1 }] })
    );
    assert.throws(() =>
        reportPayload(table(), {
            ...base,
            shape: 'ffa',
            participants: [{ playerId: 1 }, { playerId: 2 }],
        })
    );
});

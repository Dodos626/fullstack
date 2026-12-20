const test = require('node:test');
const assert = require('node:assert/strict');
const {
    textFor,
    pairedMessages,
    clockMessages,
    reminderMessages,
    confirmMessages,
    dueClock,
} = require('../modules/scoreboard/scoreboard.notify');

const live = { id: 3, status: 'live', currentRound: 2 };
const entries = [
    { playerId: 1, dropped: false },
    { playerId: 2, dropped: false },
    { playerId: 3, dropped: true },
    { playerId: 4, dropped: false },
    { playerId: 5, dropped: false },
];
const seat = (playerId, firstName) => ({ playerId, player: { firstName } });
const tables = [
    {
        id: 10,
        tableNumber: 1,
        status: 'pending',
        meta: {},
        participants: [seat(1, 'Anna'), seat(2, 'Mira')],
    },
    {
        id: 11,
        tableNumber: 2,
        status: 'pending',
        meta: {},
        participants: [seat(3, 'Nikos'), seat(4, 'Eleni')],
    },
];
const render = (messages, language = 'en') =>
    messages.map((message) => [message.playerId, message.text(textFor(language))]);

test('a new pairing reaches active seated players and byes, in their language', () => {
    const messages = pairedMessages(live, entries, 2, tables, [5]);
    assert.deepEqual(render(messages), [
        [1, 'Round 2: table 1 vs Mira'],
        [2, 'Round 2: table 1 vs Anna'],
        [4, 'Round 2: table 2 vs Nikos'],
        [5, 'Round 2: you have a bye'],
    ]);
    assert.deepEqual(render(messages, 'el')[0], [1, 'Γύρος 2: τραπέζι 1 με Mira']);
    // Unknown languages fall back to English.
    assert.equal(messages[0].text(textFor('de')), 'Round 2: table 1 vs Mira');
});

test('nothing is sent outside a live tournament or to dropped players', () => {
    assert.deepEqual(pairedMessages({ ...live, status: 'finished' }, entries, 2, tables), []);
    assert.deepEqual(pairedMessages({ ...live, status: 'draft' }, entries, 2, tables), []);
    assert.ok(!pairedMessages(live, entries, 2, tables).some((m) => m.playerId === 3));
});

test("time's up only reaches tables without a result; five minutes reaches every open table", () => {
    const round = [
        tables[0],
        { ...tables[1], meta: { report: { reportedBy: 4 } } },
        { id: 12, tableNumber: 3, status: 'completed', meta: {}, participants: [seat(5, 'Theo')] },
    ];
    assert.deepEqual(
        clockMessages(live, entries, 'timeUp', round).map((m) => m.playerId),
        [1, 2]
    );
    assert.deepEqual(
        clockMessages(live, entries, 'fiveMinutes', round).map((m) => m.playerId),
        [1, 2, 4]
    );
    assert.equal(
        clockMessages(live, entries, 'timeUp', round)[0].text(textFor('el')),
        'Γύρος 2: ο χρόνος τελείωσε. Δήλωσε το αποτέλεσμα.'
    );
});

test('reminders skip finished or reported tables; confirmations skip the reporter', () => {
    assert.deepEqual(
        reminderMessages(live, entries, tables[0]).map((m) => m.playerId),
        [1, 2]
    );
    assert.deepEqual(reminderMessages(live, entries, { ...tables[0], status: 'completed' }), []);
    assert.deepEqual(reminderMessages(live, entries, { ...tables[0], meta: { report: {} } }), []);
    const confirm = confirmMessages(live, entries, tables[0], 1);
    assert.deepEqual(render(confirm), [[2, 'Anna reported your result. Please confirm it.']]);
});

test('round clock: five minutes left, then time is up, each once, never stale', () => {
    const end = Date.parse('2026-12-21T20:00:00Z');
    const at = (minutes) => end + minutes * 60_000;
    assert.equal(dueClock({ roundEndsAt: end, now: at(-6) }), null);
    assert.equal(dueClock({ roundEndsAt: end, now: at(-5) }), 'fiveMinutes');
    assert.equal(dueClock({ roundEndsAt: end, now: at(-1), sent: { fiveMinutes: true } }), null);
    assert.equal(dueClock({ roundEndsAt: end, now: at(0) }), 'timeUp');
    assert.equal(dueClock({ roundEndsAt: end, now: at(2), sent: { fiveMinutes: true } }), 'timeUp');
    assert.equal(dueClock({ roundEndsAt: end, now: at(2), sent: { timeUp: true } }), null);
    // A server restart long after the round ended sends nothing.
    assert.equal(dueClock({ roundEndsAt: end, now: at(11) }), null);
    assert.equal(dueClock({ roundEndsAt: null, now: at(0) }), null);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    signupOf,
    signupBlock,
    isPublicDraft,
    tournamentIcs,
} = require('../modules/scoreboard/scoreboard.signup');
const {
    tournamentCreateSchema,
    tournamentUpdateSchema,
} = require('../modules/scoreboard/scoreboard.schemas');

const draft = (signup, extra = {}) => ({
    status: 'draft',
    currentRound: 0,
    meta: signup ? { signup } : {},
    ...extra,
});
const player = { id: 4 };
const now = new Date('2026-12-21T12:00:00Z');

test('sign-up is closed unless the organiser opens it', () => {
    assert.deepEqual(signupOf(draft()), { open: false, closesAt: null });
    assert.equal(signupBlock(draft(), { player, now }), 'closed');
    assert.equal(isPublicDraft(draft()), false);
    assert.equal(isPublicDraft(draft({ open: true })), true);
    assert.equal(signupBlock(draft({ open: true }), { player, now }), null);
});

test('the deadline closes sign-up at the stated time', () => {
    const closing = draft({ open: true, closesAt: '2026-12-21T12:00:00Z' });
    assert.equal(signupBlock(closing, { player, now: new Date('2026-12-21T11:59:59Z') }), null);
    assert.equal(signupBlock(closing, { player, now }), 'deadline');
});

test('players cannot join or leave once round 1 is paired or the event is live', () => {
    const open = { open: true };
    assert.equal(signupBlock(draft(open, { currentRound: 1 }), { player, now }), 'started');
    assert.equal(signupBlock(draft(open, { status: 'live' }), { player, now }), 'started');
    assert.equal(signupBlock(draft(open, { status: 'finished' }), { player, now }), 'started');
});

test('a login without a player profile cannot join, and closed beats missing profile', () => {
    assert.equal(signupBlock(draft({ open: true }), { player: null, now }), 'noPlayer');
    assert.equal(signupBlock(draft(), { player: null, now }), 'closed');
});

test('tournament forms accept sign-up settings and reject bad input', () => {
    const base = { leaderboardId: 1, name: 'Friday Commander', kind: 'commander-night' };
    const parsed = tournamentCreateSchema.parse({
        ...base,
        signup: { open: true, closesAt: '2026-12-24T18:00:00Z' },
    });
    assert.equal(parsed.signup.open, true);
    assert.ok(parsed.signup.closesAt instanceof Date);
    assert.equal(tournamentUpdateSchema.parse({ signup: { open: false } }).signup.open, false);
    assert.throws(() => tournamentUpdateSchema.parse({ signup: { open: 'yes' } }));
    assert.ok(
        tournamentUpdateSchema.parse({ startsAt: '2026-12-24T18:00' }).startsAt instanceof Date
    );
});

test('calendar files are valid iCalendar with escaped, folded text', () => {
    const ics = tournamentIcs({
        id: 7,
        name: 'Commander night; casual, pods',
        startsAt: '2026-12-24T18:00:00Z',
        notes: 'MTG Commander\nBring a deck',
        location: 'Λέσχη Φίλων Φανταστικού, Αθήνα',
        url: 'https://scoreboard.example.com/tournaments/7',
        now,
    });
    const lines = ics.split('\r\n');
    assert.equal(lines[0], 'BEGIN:VCALENDAR');
    assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
    assert.ok(lines.includes('UID:tournament-7@scoreboard'));
    assert.ok(lines.includes('DTSTART:20261224T180000Z'));
    assert.ok(lines.includes('DTEND:20261224T210000Z'));
    assert.ok(lines.includes('DTSTAMP:20261221T120000Z'));
    assert.ok(lines.includes('SUMMARY:Commander night\\; casual\\, pods'));
    assert.ok(lines.includes('DESCRIPTION:MTG Commander\\nBring a deck'));
    assert.ok(lines.includes('URL:https://scoreboard.example.com/tournaments/7'));
    for (const line of lines) assert.ok(Buffer.byteLength(line, 'utf8') <= 75, line);
    // Unfolding restores the Greek location without broken characters.
    const unfolded = ics.replace(/\r\n /g, '');
    assert.ok(unfolded.includes('LOCATION:Λέσχη Φίλων Φανταστικού\\, Αθήνα'));
});

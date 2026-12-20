const test = require('node:test');
const assert = require('node:assert/strict');
const {
    perRound,
    isPairedTable,
    withoutSeated,
    lateAfterUnpair,
} = require('../modules/scoreboard/scoreboard.rounds');
const {
    cutSizeFor,
    computeTournamentStandings,
} = require('../modules/scoreboard/scoreboard.tournament');
const { canSee } = require('../modules/scoreboard/scoreboard.signup');

const pairings = {
    1: { phase: 'swiss', tables: [[1, 2]], byes: [3], losses: [4] },
    2: { phase: 'swiss', tables: [[1, 3]], byes: [], losses: [4] },
    3: { phase: 'cut', tables: [[5, 6, 7, 8]], byes: [1, 2], seeds: [1, 2, 5, 6, 7, 8] },
    4: { phase: 'elim', tables: [[1, 2]], byes: [9] },
};

test('only scored rounds give byes and missed-round losses', () => {
    assert.deepEqual(perRound(pairings, 'byes'), { 1: [3] });
    assert.deepEqual(perRound(pairings, 'losses'), { 1: [4], 2: [4] });
    assert.deepEqual(perRound(undefined, 'byes'), {});
});

test('top cut seeds waiting for the final get no free win in standings or form', () => {
    const entrants = [1, 2, 3].map((playerId) => ({ playerId }));
    const rows = computeTournamentStandings(entrants, [], {
        scoring: 'cedh',
        byes: perRound(pairings, 'byes'),
    });
    const row = (id) => rows.find((entry) => entry.playerId === id);
    assert.equal(row(1).points, 0);
    assert.deepEqual(row(1).roundResults, {});
    assert.equal(row(3).points, 5);
    assert.deepEqual(row(3).roundResults, { 1: 'bye' });
});

test('paired tables are recognised whatever the seat order', () => {
    const seat = (...ids) => ids.map((playerId) => ({ playerId }));
    assert.equal(isPairedTable(pairings, { round: 2, participants: seat(3, 1) }), true);
    assert.equal(isPairedTable(pairings, { round: 2, participants: seat(1, 2) }), false);
    assert.equal(isPairedTable(pairings, { round: 1, participants: seat(1) }), false);
    assert.equal(isPairedTable(pairings, { round: 9, participants: seat(1, 2) }), false);
    assert.equal(isPairedTable({}, { round: 1, participants: [] }), false);
});

test('a late player seated by hand leaves the round byes and losses', () => {
    const next = withoutSeated(pairings, 1, [3, 4, 7]);
    assert.deepEqual(next[1], { ...pairings[1], byes: [], losses: [] });
    assert.equal(next[2], pairings[2]);
    assert.equal(withoutSeated(pairings, 2, [1, 3]), null);
    assert.equal(withoutSeated(pairings, 3, [1]), null);
    assert.equal(withoutSeated(pairings, 7, [1]), null);
});

test('unpairing a round moves late entries back to it', () => {
    assert.deepEqual(lateAfterUnpair({ from: 3, missed: 'bye' }, 2), { from: 2, missed: 'bye' });
    assert.equal(lateAfterUnpair({ from: 2, missed: 'loss' }, 1), null);
    const kept = { from: 2, missed: 'loss' };
    assert.equal(lateAfterUnpair(kept, 3), kept);
    assert.equal(lateAfterUnpair(undefined, 2), null);
});

test('a smaller top cut is played when drops leave too few players', () => {
    assert.equal(cutSizeFor('swiss', 8, 8), 8);
    assert.equal(cutSizeFor('swiss', 8, 7), 4);
    assert.equal(cutSizeFor('swiss', 4, 3), 2);
    assert.equal(cutSizeFor('swiss', 8, 1), 0);
    assert.equal(cutSizeFor('pods', 16, 12), 10);
    assert.equal(cutSizeFor('pods', 10, 9), 4);
    assert.equal(cutSizeFor('pods', 4, 3), 0);
    assert.equal(cutSizeFor('draft', 8, 7), 0);
    assert.equal(cutSizeFor('roundrobin', 4, 3), 2);
    assert.equal(cutSizeFor('tables', 6, 5), 5);
    assert.equal(cutSizeFor('tables', 4, 1), 0);
});

test('tournaments and their tables are visible to members or when public', () => {
    const active = { active: true };
    const hidden = { active: false };
    const live = { status: 'live' };
    const draft = { status: 'draft', meta: {} };
    const openDraft = { status: 'draft', meta: { signup: { open: true } } };
    assert.equal(canSee(live, active, false), true);
    assert.equal(canSee(live, hidden, false), false);
    assert.equal(canSee(draft, active, false), false);
    assert.equal(canSee(openDraft, active, false), true);
    assert.equal(canSee(draft, hidden, true), true);
    // A casual game outside any tournament.
    assert.equal(canSee({}, active, false), true);
    assert.equal(canSee({}, hidden, false), false);
});

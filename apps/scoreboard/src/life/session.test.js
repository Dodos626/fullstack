import test from 'node:test';
import assert from 'node:assert/strict';
import {
    GROUP_MS,
    adjust,
    backIn,
    createSession,
    endMatchGame,
    knockOut,
    matchState,
    prefillOf,
    remember,
    removeSeat,
    resetLife,
    resultOf,
    setPlayer,
    setSeatCount,
    setSeatStart,
    settle,
    undo,
} from './session.js';

const leaderboard = { id: 1, name: 'Commander', slug: 'edh', gameType: 'mtg', format: 'commander' };
const players = ['Anna', 'Nikos', 'Maria', 'Petros'].map((name, index) => ({
    id: index + 1,
    username: name.toLowerCase(),
    displayName: name,
    firstName: name,
}));
const pod = (count = 4) =>
    createSession({
        leaderboard,
        life: { start: 40, seats: count },
        shape: 'ffa',
        players: players.slice(0, count),
    });
const keyOf = (session, index) => session.seats[index].key;

test('a new game opens with the format seats and starting life', () => {
    const commander = createSession({ leaderboard, life: { start: 40, seats: 4 }, shape: 'ffa' });
    assert.equal(commander.seats.length, 4);
    assert.ok(commander.seats.every((seat) => seat.life === 40 && !seat.player));
    const duel = createSession({ leaderboard, life: { start: 20, seats: 4 }, shape: '1v1' });
    assert.equal(duel.seats.length, 2);
    assert.equal(duel.seats[0].life, 20);
});

test('reaching 0 knocks a player out once it settles; gaining life brings them back', () => {
    let session = pod();
    const nikos = keyOf(session, 1);
    session = adjust(session, nikos, -40);
    session = settle(session, [nikos], 1000);
    assert.deepEqual(session.seats[1].out, { group: 1, auto: true });
    session = adjust(session, nikos, 3);
    session = settle(session, [nikos], 2000);
    assert.equal(session.seats[1].out, null);
});

test('a manual knock-out stays even with life above 0, and Back in undoes it', () => {
    let session = knockOut(pod(), keyOf(pod(), 0));
    session = knockOut(pod(), keyOf(pod(), 0));
    const anna = keyOf(session, 0);
    assert.equal(session.seats[0].out, null, 'unknown keys change nothing');
    session = knockOut(session, anna, { now: 0 });
    session = settle(session, [anna], 10);
    assert.ok(session.seats[0].out);
    assert.equal(backIn(session, anna).seats[0].out, null);
});

test('players out in reverse order get places from last to first', () => {
    let session = pod();
    session = knockOut(session, keyOf(session, 3), { now: 0 });
    session = knockOut(session, keyOf(session, 1), { now: GROUP_MS + 1 });
    session = knockOut(session, keyOf(session, 0), { now: 3 * GROUP_MS });
    const result = resultOf(session);
    assert.equal(result.decided, true);
    assert.equal(result.winner, keyOf(session, 2));
    assert.deepEqual(
        session.seats.map((seat) => result.placements[seat.key]),
        [2, 3, 1, 4]
    );
});

test('players out at the same moment share a place, and everyone out at once is a draw', () => {
    let session = pod();
    session = knockOut(session, keyOf(session, 0), { now: 0 });
    session = knockOut(session, keyOf(session, 1), { now: 1000 });
    let result = resultOf(session, { winner: keyOf(session, 2) });
    assert.deepEqual(
        session.seats.map((seat) => result.placements[seat.key]),
        [3, 3, 1, 2]
    );

    session = knockOut(session, keyOf(session, 2), { now: 20000 });
    session = knockOut(session, keyOf(session, 3), { now: 20500 });
    result = resultOf(session);
    assert.equal(result.draw, true);
    assert.deepEqual(
        session.seats.map((seat) => result.placements[seat.key]),
        [3, 3, 1, 1]
    );
});

test('several players still in need a winner or a draw', () => {
    const session = knockOut(pod(), keyOf(pod(), 0));
    assert.equal(resultOf(session).decided, false);
    const fresh = pod();
    const drawn = resultOf(fresh, { draw: true });
    assert.equal(drawn.draw, true);
    assert.ok(Object.values(drawn.placements).every((place) => place === 1));
});

test('joint 2nd keeps the winner and ranks everyone else together', () => {
    let session = pod();
    session = knockOut(session, keyOf(session, 0), { now: 0 });
    session = knockOut(session, keyOf(session, 1), { now: 10000 });
    session = knockOut(session, keyOf(session, 2), { now: 20000 });
    const result = resultOf(session, { joint: true });
    assert.deepEqual(
        session.seats.map((seat) => result.placements[seat.key]),
        [2, 2, 2, 1]
    );
});

test('undo restores life and knock-outs', () => {
    let session = pod();
    const anna = keyOf(session, 0);
    session = adjust(remember(session), anna, -5);
    session = knockOut(remember(session), anna);
    session = undo(session);
    assert.equal(session.seats[0].out, null);
    assert.equal(session.seats[0].life, 35);
    session = undo(session);
    assert.equal(session.seats[0].life, 40);
});

test('seats: add, remove only untouched ones, never below the minimum', () => {
    let session = pod();
    session = setSeatCount(session, 6);
    assert.equal(session.seats.length, 6);
    session = adjust(session, keyOf(session, 5), -1);
    session = setSeatCount(session, 2);
    assert.equal(session.seats.length, 2);
    assert.equal(session.seats[1].life, 39, 'the touched seat stays');
    assert.equal(removeSeat(session, keyOf(session, 0)).seats.length, 2);
    const duel = createSession({ leaderboard, life: { start: 20 }, shape: '1v1' });
    assert.equal(setSeatCount(duel, 4).seats.length, 2);
});

test('a hero sets the starting life of an untouched seat only', () => {
    let session = createSession({ leaderboard, life: { start: 40, fromHero: true }, shape: '1v1' });
    session = setSeatStart(session, keyOf(session, 0), 15);
    assert.equal(session.seats[0].life, 15);
    session = adjust(session, keyOf(session, 1), -2);
    session = setSeatStart(session, keyOf(session, 1), 36);
    assert.equal(session.seats[1].life, 38);
    assert.equal(resetLife(session).seats[1].life, 36);
});

test('best of 3: each game resets life and the match ends at two wins', () => {
    let session = createSession({
        leaderboard,
        life: { start: 20 },
        shape: '1v1',
        bestOf: 3,
        players: players.slice(0, 2),
    });
    const lose = (current, index) =>
        resultOf(knockOut(current, keyOf(current, index), { now: Date.now() }));
    session = endMatchGame(session, lose(session, 1));
    assert.equal(session.seats[1].out, null);
    assert.equal(session.seats[1].life, 20);
    assert.deepEqual(matchState(session).wins, [1, 0]);
    assert.equal(matchState(session).finished, false);
    session = endMatchGame(session, lose(session, 1));
    assert.deepEqual(session.games, ['a', 'a']);
    assert.equal(matchState(session).finished, true);
});

test('the prefill uses player ids, carries decks and switches to dropdowns for shared places', () => {
    let session = pod(3);
    session = setPlayer(session, keyOf(session, 2), players[3]);
    session = {
        ...session,
        seats: session.seats.map((seat, index) =>
            index === 0 ? { ...seat, meta: { commander: 'Krenko, Mob Boss' } } : seat
        ),
    };
    session = knockOut(session, keyOf(session, 0), { now: 0 });
    session = knockOut(session, keyOf(session, 1), { now: 100 });
    const prefill = prefillOf(session, resultOf(session));
    assert.deepEqual(prefill.placements, { 1: 2, 2: 2, 4: 1 });
    assert.equal(prefill.placeMode, 'winner');
    assert.deepEqual(prefill.participantMeta, { 1: { commander: 'Krenko, Mob Boss' } });
    assert.equal(prefill.players[2].displayName, 'Petros');

    let four = pod();
    four = knockOut(four, keyOf(four, 0), { now: 0 });
    four = knockOut(four, keyOf(four, 1), { now: 100 });
    four = knockOut(four, keyOf(four, 2), { now: 60000 });
    const shared = prefillOf(four, resultOf(four));
    assert.deepEqual(shared.placements, { 1: 3, 2: 3, 3: 2, 4: 1 });
    assert.equal(shared.placeMode, 'select');

    let ordered = pod();
    ordered = knockOut(ordered, keyOf(ordered, 0), { now: 0 });
    ordered = knockOut(ordered, keyOf(ordered, 1), { now: 60000 });
    ordered = knockOut(ordered, keyOf(ordered, 2), { now: 120000 });
    assert.equal(prefillOf(ordered, resultOf(ordered)).placeMode, 'tap');
});

test('a playoff table where everyone went out together can still pick a winner', () => {
    let duel = createSession({ leaderboard, life: { start: 20 }, shape: '1v1' });
    duel = knockOut(duel, keyOf(duel, 0), { now: 0 });
    duel = knockOut(duel, keyOf(duel, 1), { now: 100 });
    assert.equal(resultOf(duel).draw, true);
    const picked = resultOf(duel, { winner: keyOf(duel, 1) });
    assert.equal(picked.winner, keyOf(duel, 1));
    assert.equal(picked.placements[keyOf(duel, 0)], 2);
});

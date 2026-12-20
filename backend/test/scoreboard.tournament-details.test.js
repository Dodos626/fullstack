const test = require('node:test');
const assert = require('node:assert/strict');

test('tournament colours follow the latest earlier confirmed colours per player', async () => {
    const { tournamentColors } =
        await import('../../apps/scoreboard/src/games/tournamentDetails.js');
    const table = (id, round, participants, extra = {}) => ({
        id,
        round,
        tournamentId: 7,
        shape: '1v1',
        status: 'completed',
        participants,
        ...extra,
    });
    const seat = (playerId, colors) => ({ playerId, meta: colors ? { colors } : {} });
    const current = table(5, 3, [seat(2), seat(1)], { status: 'pending' });
    const rounds = [
        {
            games: [
                table(1, 1, [seat(1, ['R']), seat(2, ['U'])]),
                table(2, 2, [seat(1, ['B', 'G']), seat(2)]),
                table(3, 2, [seat(1, ['W'])], { status: 'pending' }),
                table(4, 4, [seat(1, ['W'])]),
                table(6, 2, [seat(1, ['W'])], { tournamentId: 8 }),
            ],
        },
    ];
    // Player 2 recorded no colours in round 2, so round 1's colours still carry.
    assert.deepEqual(tournamentColors(current, rounds), { 1: ['B', 'G'], 2: ['U'] });
    assert.deepEqual(tournamentColors({ ...current, status: 'completed' }, rounds), {});
    assert.deepEqual(
        tournamentColors({ ...current, participants: [seat(1, ['C']), seat(2)] }, rounds),
        { 2: ['U'] }
    );
    assert.deepEqual(tournamentColors({ ...current, participants: [seat(1), seat(3)] }, rounds), {
        1: ['B', 'G'],
    });
    assert.deepEqual(tournamentColors({ ...current, round: 1 }, rounds), {});
});

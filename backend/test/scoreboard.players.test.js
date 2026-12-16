const test = require('node:test');
const assert = require('node:assert/strict');
const { serializePlayer, assertCanEditPlayer } = require('../modules/scoreboard/services/shared');
const { computeFilterOptions } = require('../modules/scoreboard/scoreboard.stats');
const { passwordChangeSchema } = require('../modules/scoreboard/scoreboard.schemas');

const member = { id: 7, role: 'scoreboard' };
const scoreboardAdmin = { id: 9, role: 'scoreboard_admin' };
const siteAdmin = { id: 1, role: 'admin' };

const linked = {
    id: 3,
    username: 'anna',
    firstName: 'Anna',
    lastName: 'K',
    userId: 40,
    createdById: member.id,
    user: { email: 'anna@example.com', role: 'scoreboard' },
};

test('visitors see only public player fields', () => {
    const result = serializePlayer(linked);
    assert.deepEqual(Object.keys(result).sort(), [
        'displayName',
        'firstName',
        'id',
        'lastName',
        'username',
    ]);
});

test('members see hasAccount and createdById but not the login email or role', () => {
    const result = serializePlayer(linked, { viewer: member });
    assert.equal(result.hasAccount, true);
    assert.equal(result.createdById, member.id);
    assert.equal(result.account, undefined);
});

test('admins see the login email and role', () => {
    for (const viewer of [scoreboardAdmin, siteAdmin]) {
        const result = serializePlayer(linked, { viewer });
        assert.deepEqual(result.account, { email: 'anna@example.com', role: 'scoreboard' });
    }
});

test('members edit their own login-less players only', () => {
    assert.doesNotThrow(() => assertCanEditPlayer(member, { createdById: member.id }));
    assert.throws(
        () => assertCanEditPlayer(member, { createdById: 8 }),
        (error) => error.status === 403
    );
});

test('players with a login can only be edited by admins', () => {
    assert.throws(
        () => assertCanEditPlayer(member, { createdById: member.id, userId: 40 }),
        (error) => error.status === 403 && /login/.test(error.message)
    );
    assert.doesNotThrow(() => assertCanEditPlayer(scoreboardAdmin, { userId: 40 }));
    assert.doesNotThrow(() => assertCanEditPlayer(siteAdmin, { userId: 40 }));
});

test('filter options group values case-insensitively, most used first', () => {
    const games = [
        { meta: { title: 'Catan' } },
        { meta: { title: 'Root' } },
        { meta: { title: 'catan' } },
        { meta: { title: ' ' } },
        { meta: {} },
        { meta: { title: 'Azul' } },
    ];
    assert.deepEqual(computeFilterOptions(games, ['title']), {
        title: [
            { value: 'Catan', games: 2 },
            { value: 'Azul', games: 1 },
            { value: 'Root', games: 1 },
        ],
    });
    assert.deepEqual(computeFilterOptions(games, []), {});
});

test('password change requires the current password and 8-128 new characters', () => {
    assert.equal(
        passwordChangeSchema.safeParse({ currentPassword: 'x', newPassword: 'longenough' }).success,
        true
    );
    assert.equal(
        passwordChangeSchema.safeParse({ currentPassword: 'x', newPassword: 'short' }).success,
        false
    );
    assert.equal(
        passwordChangeSchema.safeParse({ currentPassword: '', newPassword: 'longenough' }).success,
        false
    );
    assert.equal(
        passwordChangeSchema.safeParse({ currentPassword: 'x', newPassword: 'a'.repeat(129) })
            .success,
        false
    );
});

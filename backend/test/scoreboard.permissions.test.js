const test = require('node:test');
const assert = require('node:assert/strict');
const {
    isEditor,
    isScoreboardAdmin,
    canManage,
    assertCanManage,
} = require('../modules/scoreboard/services/shared');

const member = { id: 7, role: 'scoreboard' };
const otherMember = { id: 8, role: 'scoreboard' };
const scoreboardAdmin = { id: 9, role: 'scoreboard_admin' };
const siteAdmin = { id: 1, role: 'admin' };

test('members and both admin roles can record; plain users and visitors cannot', () => {
    assert.equal(isEditor(member), true);
    assert.equal(isEditor(scoreboardAdmin), true);
    assert.equal(isEditor(siteAdmin), true);
    assert.equal(isEditor({ id: 3, role: 'user' }), false);
    assert.equal(isEditor(undefined), false);
});

test('only scoreboard admins and the site admin are scoreboard admins', () => {
    assert.equal(isScoreboardAdmin(member), false);
    assert.equal(isScoreboardAdmin(scoreboardAdmin), true);
    assert.equal(isScoreboardAdmin(siteAdmin), true);
});

test('members manage only what they created', () => {
    const game = { createdById: member.id };
    assert.equal(canManage(member, game), true);
    assert.equal(canManage(otherMember, game), false);
    assert.equal(canManage(member, { createdById: null }), false);
    assert.equal(canManage({ id: member.id, role: 'user' }, game), false);
});

test('admins manage anything', () => {
    assert.equal(canManage(scoreboardAdmin, { createdById: member.id }), true);
    assert.equal(canManage(siteAdmin, { createdById: null }), true);
});

test('assertCanManage throws a 403 for someone else’s entity', () => {
    assert.throws(
        () => assertCanManage(otherMember, { createdById: member.id }, 'this game'),
        (error) => error.status === 403
    );
    assert.doesNotThrow(() => assertCanManage(member, { createdById: member.id }));
});

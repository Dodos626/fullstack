const test = require('node:test');
const assert = require('node:assert/strict');
const { loginSchema } = require('../modules/auth/validators/login.validator');
const { registerSchema } = require('../modules/auth/validators/register.validator');

test('login validator normalizes email addresses', () => {
    const result = loginSchema.parse({
        email: '  USER@EXAMPLE.COM ',
        password: 'Password123!',
    });

    assert.equal(result.identifier, 'user@example.com');
});

test('login validator accepts usernames as identifiers', () => {
    const result = loginSchema.parse({
        identifier: ' Theo ',
        password: 'Password123!',
    });

    assert.equal(result.identifier, 'theo');
});

test('login validator requires an identifier', () => {
    const result = loginSchema.safeParse({ password: 'Password123!' });

    assert.equal(result.success, false);
});

test('register validator rejects short passwords', () => {
    const result = registerSchema.safeParse({
        email: 'user@example.com',
        username: 'user',
        password: 'short',
    });

    assert.equal(result.success, false);
});

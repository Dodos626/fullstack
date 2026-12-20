const test = require('node:test');
const assert = require('node:assert/strict');
const { loginSchema } = require('../modules/auth/validators/login.validator');
const { registerSchema } = require('../modules/auth/validators/register.validator');
const { resetPasswordSchema } = require('../modules/auth/validators/reset-password.validator');
const { createHash, randomBytes } = require('node:crypto');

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

test('password reset requires a one-time code and a strong password', () => {
    assert.equal(
        resetPasswordSchema.safeParse({ code: 'a'.repeat(32), newPassword: 'Password123!' })
            .success,
        true
    );
    assert.equal(
        resetPasswordSchema.safeParse({ code: 'short', newPassword: 'Password123!' }).success,
        false
    );
    assert.equal(
        resetPasswordSchema.safeParse({ code: 'a'.repeat(32), newPassword: 'short' }).success,
        false
    );
});

test('password reset codes are high-entropy values that can be stored as non-reversible hashes', () => {
    const code = randomBytes(24).toString('base64url');
    const hash = createHash('sha256').update(code).digest('hex');
    assert.equal(code.length, 32);
    assert.equal(hash.length, 64);
    assert.notEqual(hash, code);
});

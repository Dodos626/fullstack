const bcrypt = require('bcrypt');
const crypto = require('node:crypto');
const { Op } = require('sequelize');
const { User } = require('../../models');

const registerUser = async ({ email, username, password }) => {
    const existingUser = await User.findOne({
        where: {
            [Op.or]: [{ email }, { username }],
        },
    });

    if (existingUser) {
        throw new Error('User already exists');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await User.create({
        email,
        username,
        passwordHash,
    });

    return user;
};

const loginUser = async ({ identifier, password }) => {
    const user = await User.findOne({
        where: identifier.includes('@') ? { email: identifier } : { username: identifier },
    });

    if (!user) {
        throw new Error('Invalid credentials');
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);

    if (!isValid) {
        throw new Error('Invalid credentials');
    }

    return user;
};

const findUserById = (id) => User.findByPk(id);

const storeRefreshTokenHash = async (user, refreshToken) => {
    user.refreshTokenHash = await bcrypt.hash(refreshToken, 10);
    await user.save({ fields: ['refreshTokenHash'] });
};

const validateRefreshToken = async (userId, refreshToken) => {
    const user = await findUserById(userId);

    if (!user?.refreshTokenHash) {
        throw new Error('Invalid session');
    }

    const isValid = await bcrypt.compare(refreshToken, user.refreshTokenHash);

    if (!isValid) {
        throw new Error('Invalid session');
    }

    return user;
};

const clearRefreshToken = async (userId) => {
    if (!userId) {
        return;
    }

    await User.update({ refreshTokenHash: null }, { where: { id: userId } });
};

// An admin gives the one-time code to the account holder. Only its hash is stored.
const createPasswordReset = async (userId, { transaction } = {}) => {
    const operation = async (tx) => {
        const user = await User.findByPk(userId, { transaction: tx });
        if (!user) throw new Error('Login not found');
        const code = crypto.randomBytes(24).toString('base64url');
        user.passwordResetHash = crypto.createHash('sha256').update(code).digest('hex');
        user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
        await user.save({
            fields: ['passwordResetHash', 'passwordResetExpiresAt'],
            transaction: tx,
        });
        return { code, expiresAt: user.passwordResetExpiresAt };
    };
    return transaction ? operation(transaction) : User.sequelize.transaction(operation);
};

const resetPassword = async ({ code, newPassword }) => {
    const hash = crypto.createHash('sha256').update(code).digest('hex');
    return User.sequelize.transaction(async (transaction) => {
        const user = await User.findOne({
            where: { passwordResetHash: hash },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });
        if (
            !user ||
            !user.passwordResetExpiresAt ||
            user.passwordResetExpiresAt.getTime() <= Date.now()
        ) {
            throw new Error('Invalid or expired reset code');
        }
        user.passwordHash = await bcrypt.hash(newPassword, 10);
        user.refreshTokenHash = null;
        user.passwordResetHash = null;
        user.passwordResetExpiresAt = null;
        await user.save({
            fields: [
                'passwordHash',
                'refreshTokenHash',
                'passwordResetHash',
                'passwordResetExpiresAt',
            ],
            transaction,
        });
        return user;
    });
};

module.exports = {
    registerUser,
    loginUser,
    findUserById,
    storeRefreshTokenHash,
    validateRefreshToken,
    clearRefreshToken,
    createPasswordReset,
    resetPassword,
};

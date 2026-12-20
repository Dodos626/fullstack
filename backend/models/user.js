'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class User extends Model {}

    User.init(
        {
            email: {
                type: DataTypes.STRING,
                allowNull: true,
                unique: true,
            },

            username: {
                type: DataTypes.STRING,
                allowNull: false,
                unique: true,
            },

            passwordHash: {
                type: DataTypes.STRING,
                allowNull: false,
            },

            role: {
                type: DataTypes.STRING,
                allowNull: false,
                defaultValue: 'user',
                validate: {
                    isIn: [['admin', 'user', 'guest', 'scoreboard', 'scoreboard_admin']],
                },
            },

            refreshTokenHash: {
                type: DataTypes.STRING,
                allowNull: true,
            },

            passwordResetHash: {
                type: DataTypes.STRING,
                allowNull: true,
            },

            passwordResetExpiresAt: {
                type: DataTypes.DATE,
                allowNull: true,
            },
        },
        {
            sequelize,
            modelName: 'User',
        }
    );

    return User;
};

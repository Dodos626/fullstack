'use strict';

// Club challenges: a goal (metric + target) every player works towards between two dates,
// optionally narrowed to one game or one leaderboard. Progress is computed from games.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.createTable('ScoreboardChallenges', {
            id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
            title: { type: Sequelize.STRING(120), allowNull: false },
            description: { type: Sequelize.TEXT, allowNull: true },
            metric: { type: Sequelize.STRING(30), allowNull: false },
            target: { type: Sequelize.INTEGER, allowNull: false },
            gameType: { type: Sequelize.STRING(40), allowNull: true },
            leaderboardId: {
                type: Sequelize.INTEGER,
                allowNull: true,
                references: { model: 'ScoreboardLeaderboards', key: 'id' },
                onDelete: 'SET NULL',
            },
            startsAt: { type: Sequelize.DATE, allowNull: false },
            endsAt: { type: Sequelize.DATE, allowNull: false },
            createdById: {
                type: Sequelize.INTEGER,
                allowNull: true,
                references: { model: 'Users', key: 'id' },
                onDelete: 'SET NULL',
            },
            createdAt: { type: Sequelize.DATE, allowNull: false },
            updatedAt: { type: Sequelize.DATE, allowNull: false },
        });
        await queryInterface.addIndex('ScoreboardChallenges', ['endsAt'], {
            name: 'scoreboard_challenges_ends_at',
        });
    },

    async down(queryInterface) {
        await queryInterface.dropTable('ScoreboardChallenges');
    },
};

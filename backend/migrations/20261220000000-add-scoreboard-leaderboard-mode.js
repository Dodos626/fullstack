'use strict';

module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.addColumn('ScoreboardLeaderboards', 'mode', {
            type: Sequelize.STRING(20),
            allowNull: false,
            defaultValue: 'competitive',
        });
    },
    async down(queryInterface) {
        await queryInterface.removeColumn('ScoreboardLeaderboards', 'mode');
    },
};

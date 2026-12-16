'use strict';

// Adds the `scoreboard_admin` role: full control of the scoreboard app (leaderboards,
// players, logins, anyone's games and tournaments). `scoreboard` members keep recording
// games and running tournaments, and can change or delete only what they created.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.query(
            'ALTER TABLE "Users" DROP CONSTRAINT IF EXISTS "users_role_check";'
        );
        await queryInterface.sequelize.query(
            "ALTER TABLE \"Users\" ADD CONSTRAINT \"users_role_check\" CHECK (\"role\" IN ('admin', 'user', 'guest', 'scoreboard', 'scoreboard_admin'));"
        );
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query(
            "UPDATE \"Users\" SET role = 'scoreboard' WHERE role = 'scoreboard_admin';"
        );
        await queryInterface.sequelize.query(
            'ALTER TABLE "Users" DROP CONSTRAINT IF EXISTS "users_role_check";'
        );
        await queryInterface.sequelize.query(
            "ALTER TABLE \"Users\" ADD CONSTRAINT \"users_role_check\" CHECK (\"role\" IN ('admin', 'user', 'guest', 'scoreboard'));"
        );
    },
};

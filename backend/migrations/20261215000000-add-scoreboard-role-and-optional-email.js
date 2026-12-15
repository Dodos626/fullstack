'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.query(
            'ALTER TABLE "Users" ALTER COLUMN email DROP NOT NULL;'
        );
        await queryInterface.sequelize.query(
            'ALTER TABLE "Users" DROP CONSTRAINT IF EXISTS "users_role_check";'
        );
        await queryInterface.sequelize.query(
            "ALTER TABLE \"Users\" ADD CONSTRAINT \"users_role_check\" CHECK (\"role\" IN ('admin', 'user', 'guest', 'scoreboard'));"
        );
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query(
            "UPDATE \"Users\" SET role = 'user' WHERE role = 'scoreboard';"
        );
        await queryInterface.sequelize.query(
            'UPDATE "Users" SET email = username || \'@invalid.local\' WHERE email IS NULL;'
        );
        await queryInterface.sequelize.query(
            'ALTER TABLE "Users" DROP CONSTRAINT IF EXISTS "users_role_check";'
        );
        await queryInterface.sequelize.query(
            'ALTER TABLE "Users" ADD CONSTRAINT "users_role_check" CHECK ("role" IN (\'admin\', \'user\', \'guest\'));'
        );
        await queryInterface.sequelize.query(
            'ALTER TABLE "Users" ALTER COLUMN email SET NOT NULL;'
        );
    },
};

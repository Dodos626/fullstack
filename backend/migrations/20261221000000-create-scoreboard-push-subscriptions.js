'use strict';
// Phone notifications: one row per device a user turned notifications on for.
module.exports = {
    async up(q, S) {
        await q.createTable('ScoreboardPushSubscriptions', {
            id: { type: S.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
            userId: {
                type: S.INTEGER,
                allowNull: false,
                references: { model: 'Users', key: 'id' },
                onDelete: 'CASCADE',
            },
            endpoint: { type: S.TEXT, allowNull: false, unique: true },
            keys: { type: S.JSONB, allowNull: false },
            language: { type: S.STRING(5), allowNull: false, defaultValue: 'en' },
            createdAt: { type: S.DATE, allowNull: false },
            updatedAt: { type: S.DATE, allowNull: false },
        });
        await q.addIndex('ScoreboardPushSubscriptions', ['userId']);
    },
    async down(q) {
        await q.dropTable('ScoreboardPushSubscriptions');
    },
};

'use strict';
module.exports = {
    async up(q, S) {
        await q.createTable('ScoreboardDecks', {
            id: { type: S.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
            playerId: {
                type: S.INTEGER,
                allowNull: false,
                references: { model: 'ScoreboardPlayers', key: 'id' },
                onDelete: 'CASCADE',
            },
            gameType: { type: S.STRING(40), allowNull: false },
            format: { type: S.STRING(40), allowNull: false },
            name: { type: S.STRING(120), allowNull: false },
            meta: { type: S.JSONB, allowNull: false, defaultValue: {} },
            archived: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
            createdAt: { type: S.DATE, allowNull: false },
            updatedAt: { type: S.DATE, allowNull: false },
        });
        await q.addIndex('ScoreboardDecks', ['playerId']);
    },
    async down(q) {
        await q.dropTable('ScoreboardDecks');
    },
};

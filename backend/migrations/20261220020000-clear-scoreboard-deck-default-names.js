'use strict';
// Decks saved without a nickname used to store their commander or hero as the name, which
// then went stale when the commander or hero changed. Those names are cleared so the deck
// shows its current commander or hero instead.
module.exports = {
    async up(q) {
        await q.sequelize.query(`
            UPDATE "ScoreboardDecks"
            SET name = ''
            WHERE name = COALESCE(NULLIF(meta->>'commander', ''), meta->>'hero', '')
        `);
    },
    async down() {},
};

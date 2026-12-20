'use strict';
// Saved decks get an optional decklist link. Indexes for deck pages (games played with a
// saved deck) and player attendance (tournaments a player entered).
module.exports = {
    async up(q, S) {
        await q.addColumn('ScoreboardDecks', 'link', {
            type: S.STRING(500),
            allowNull: false,
            defaultValue: '',
        });
        await q.sequelize.query(
            `CREATE INDEX IF NOT EXISTS "scoreboard_participants_saved_deck"
             ON "ScoreboardGameParticipants" (((meta->>'savedDeckId')))
             WHERE meta ? 'savedDeckId'`
        );
        await q.addIndex('ScoreboardTournamentPlayers', ['playerId'], {
            name: 'scoreboard_tournament_players_player',
        });
        await q.addIndex('ScoreboardGames', ['status', 'playedAt'], {
            name: 'scoreboard_games_status_played_at',
        });
    },
    async down(q) {
        await q.removeIndex('ScoreboardGames', 'scoreboard_games_status_played_at');
        await q.removeIndex('ScoreboardTournamentPlayers', 'scoreboard_tournament_players_player');
        await q.sequelize.query('DROP INDEX IF EXISTS "scoreboard_participants_saved_deck"');
        await q.removeColumn('ScoreboardDecks', 'link');
    },
};

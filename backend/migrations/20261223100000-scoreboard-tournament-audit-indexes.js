'use strict';
// Tournaments are listed per leaderboard (leaderboard page, overview, deletes) and the audit
// log is paged newest first.
module.exports = {
    async up(q) {
        await q.sequelize.query(
            `CREATE INDEX IF NOT EXISTS "scoreboard_tournaments_leaderboard"
             ON "ScoreboardTournaments" ("leaderboardId")`
        );
        await q.sequelize.query(
            `CREATE INDEX IF NOT EXISTS "scoreboard_audit_created"
             ON "ScoreboardAuditLogs" ("createdAt")`
        );
    },
    async down(q) {
        await q.sequelize.query('DROP INDEX IF EXISTS "scoreboard_audit_created"');
        await q.sequelize.query('DROP INDEX IF EXISTS "scoreboard_tournaments_leaderboard"');
    },
};

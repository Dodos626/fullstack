'use strict';

const timestamps = (Sequelize) => ({
    createdAt: { type: Sequelize.DATE, allowNull: false },
    updatedAt: { type: Sequelize.DATE, allowNull: false },
});

const userReference = (Sequelize) => ({
    type: Sequelize.INTEGER,
    allowNull: true,
    references: { model: 'Users', key: 'id' },
    onDelete: 'SET NULL',
});

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.transaction(async (transaction) => {
            await queryInterface.createTable(
                'ScoreboardPlaces',
                {
                    id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
                    slug: { type: Sequelize.STRING(80), allowNull: false, unique: true },
                    name: { type: Sequelize.STRING(120), allowNull: false },
                    description: { type: Sequelize.TEXT, allowNull: true },
                    location: { type: Sequelize.STRING(200), allowNull: true },
                    active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
                    createdById: userReference(Sequelize),
                    ...timestamps(Sequelize),
                },
                { transaction }
            );

            await queryInterface.createTable(
                'ScoreboardPlayers',
                {
                    id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
                    username: { type: Sequelize.STRING(40), allowNull: false, unique: true },
                    firstName: { type: Sequelize.STRING(60), allowNull: false },
                    lastName: { type: Sequelize.STRING(60), allowNull: false, defaultValue: '' },
                    userId: { ...userReference(Sequelize), unique: true },
                    createdById: userReference(Sequelize),
                    ...timestamps(Sequelize),
                },
                { transaction }
            );

            await queryInterface.createTable(
                'ScoreboardPlacePlayers',
                {
                    placeId: {
                        type: Sequelize.INTEGER,
                        allowNull: false,
                        primaryKey: true,
                        references: { model: 'ScoreboardPlaces', key: 'id' },
                        onDelete: 'CASCADE',
                    },
                    playerId: {
                        type: Sequelize.INTEGER,
                        allowNull: false,
                        primaryKey: true,
                        references: { model: 'ScoreboardPlayers', key: 'id' },
                        onDelete: 'CASCADE',
                    },
                    ...timestamps(Sequelize),
                },
                { transaction }
            );

            await queryInterface.createTable(
                'ScoreboardLeaderboards',
                {
                    id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
                    placeId: {
                        type: Sequelize.INTEGER,
                        allowNull: false,
                        references: { model: 'ScoreboardPlaces', key: 'id' },
                        onDelete: 'CASCADE',
                    },
                    slug: { type: Sequelize.STRING(80), allowNull: false },
                    name: { type: Sequelize.STRING(120), allowNull: false },
                    description: { type: Sequelize.TEXT, allowNull: true },
                    gameType: { type: Sequelize.STRING(40), allowNull: false },
                    format: { type: Sequelize.STRING(40), allowNull: false },
                    defaultShape: { type: Sequelize.STRING(10), allowNull: false },
                    tags: {
                        type: Sequelize.ARRAY(Sequelize.STRING(40)),
                        allowNull: false,
                        defaultValue: [],
                    },
                    pointsConfig: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
                    active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
                    createdById: userReference(Sequelize),
                    ...timestamps(Sequelize),
                },
                { transaction }
            );
            await queryInterface.addIndex('ScoreboardLeaderboards', ['placeId', 'slug'], {
                unique: true,
                name: 'scoreboard_leaderboards_place_slug',
                transaction,
            });
            await queryInterface.addIndex('ScoreboardLeaderboards', ['tags'], {
                using: 'gin',
                name: 'scoreboard_leaderboards_tags_gin',
                transaction,
            });

            await queryInterface.createTable(
                'ScoreboardTournaments',
                {
                    id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
                    leaderboardId: {
                        type: Sequelize.INTEGER,
                        allowNull: false,
                        references: { model: 'ScoreboardLeaderboards', key: 'id' },
                        onDelete: 'CASCADE',
                    },
                    name: { type: Sequelize.STRING(120), allowNull: false },
                    kind: { type: Sequelize.STRING(40), allowNull: false },
                    status: { type: Sequelize.STRING(12), allowNull: false, defaultValue: 'draft' },
                    currentRound: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                    roundEndsAt: { type: Sequelize.DATE, allowNull: true },
                    startsAt: { type: Sequelize.DATE, allowNull: false },
                    finishedAt: { type: Sequelize.DATE, allowNull: true },
                    notes: { type: Sequelize.TEXT, allowNull: true },
                    meta: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
                    createdById: userReference(Sequelize),
                    ...timestamps(Sequelize),
                },
                { transaction }
            );
            await queryInterface.sequelize.query(
                "ALTER TABLE \"ScoreboardTournaments\" ADD CONSTRAINT \"scoreboard_tournaments_status\" CHECK (status IN ('draft', 'live', 'finished'));",
                { transaction }
            );

            await queryInterface.createTable(
                'ScoreboardTournamentPlayers',
                {
                    tournamentId: {
                        type: Sequelize.INTEGER,
                        allowNull: false,
                        primaryKey: true,
                        references: { model: 'ScoreboardTournaments', key: 'id' },
                        onDelete: 'CASCADE',
                    },
                    playerId: {
                        type: Sequelize.INTEGER,
                        allowNull: false,
                        primaryKey: true,
                        references: { model: 'ScoreboardPlayers', key: 'id' },
                        onDelete: 'CASCADE',
                    },
                    dropped: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
                    meta: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
                    ...timestamps(Sequelize),
                },
                { transaction }
            );

            await queryInterface.createTable(
                'ScoreboardGames',
                {
                    id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
                    leaderboardId: {
                        type: Sequelize.INTEGER,
                        allowNull: false,
                        references: { model: 'ScoreboardLeaderboards', key: 'id' },
                        onDelete: 'CASCADE',
                    },
                    tournamentId: {
                        type: Sequelize.INTEGER,
                        allowNull: true,
                        references: { model: 'ScoreboardTournaments', key: 'id' },
                        onDelete: 'CASCADE',
                    },
                    round: { type: Sequelize.INTEGER, allowNull: true },
                    tableNumber: { type: Sequelize.INTEGER, allowNull: true },
                    shape: { type: Sequelize.STRING(10), allowNull: false },
                    status: {
                        type: Sequelize.STRING(12),
                        allowNull: false,
                        defaultValue: 'completed',
                    },
                    playedAt: { type: Sequelize.DATE, allowNull: false },
                    notes: { type: Sequelize.TEXT, allowNull: true },
                    meta: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
                    createdById: userReference(Sequelize),
                    ...timestamps(Sequelize),
                },
                { transaction }
            );
            await queryInterface.sequelize.query(
                "ALTER TABLE \"ScoreboardGames\" ADD CONSTRAINT \"scoreboard_games_shape\" CHECK (shape IN ('1v1', 'ffa', 'teams', 'coop')); " +
                    'ALTER TABLE "ScoreboardGames" ADD CONSTRAINT "scoreboard_games_status" CHECK (status IN (\'pending\', \'completed\'));',
                { transaction }
            );
            await queryInterface.addIndex('ScoreboardGames', ['leaderboardId', 'playedAt'], {
                name: 'scoreboard_games_leaderboard_played',
                transaction,
            });
            await queryInterface.addIndex('ScoreboardGames', ['tournamentId'], {
                name: 'scoreboard_games_tournament',
                transaction,
            });

            await queryInterface.createTable(
                'ScoreboardGameParticipants',
                {
                    id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
                    gameId: {
                        type: Sequelize.INTEGER,
                        allowNull: false,
                        references: { model: 'ScoreboardGames', key: 'id' },
                        onDelete: 'CASCADE',
                    },
                    playerId: {
                        type: Sequelize.INTEGER,
                        allowNull: false,
                        references: { model: 'ScoreboardPlayers', key: 'id' },
                        onDelete: 'RESTRICT',
                    },
                    team: { type: Sequelize.INTEGER, allowNull: true },
                    placement: { type: Sequelize.INTEGER, allowNull: true },
                    result: { type: Sequelize.STRING(5), allowNull: true },
                    score: { type: Sequelize.INTEGER, allowNull: true },
                    meta: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
                    ...timestamps(Sequelize),
                },
                { transaction }
            );
            await queryInterface.sequelize.query(
                "ALTER TABLE \"ScoreboardGameParticipants\" ADD CONSTRAINT \"scoreboard_participants_result\" CHECK (result IS NULL OR result IN ('win', 'loss', 'draw'));",
                { transaction }
            );
            await queryInterface.addIndex('ScoreboardGameParticipants', ['gameId', 'playerId'], {
                unique: true,
                name: 'scoreboard_participants_game_player',
                transaction,
            });
            await queryInterface.addIndex('ScoreboardGameParticipants', ['playerId'], {
                name: 'scoreboard_participants_player',
                transaction,
            });

            await queryInterface.createTable(
                'ScoreboardAuditLogs',
                {
                    id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
                    userId: userReference(Sequelize),
                    placeId: {
                        type: Sequelize.INTEGER,
                        allowNull: true,
                        references: { model: 'ScoreboardPlaces', key: 'id' },
                        onDelete: 'SET NULL',
                    },
                    action: { type: Sequelize.STRING(20), allowNull: false },
                    entityType: { type: Sequelize.STRING(30), allowNull: false },
                    entityId: { type: Sequelize.INTEGER, allowNull: true },
                    summary: { type: Sequelize.STRING(200), allowNull: true },
                    before: { type: Sequelize.JSONB, allowNull: true },
                    after: { type: Sequelize.JSONB, allowNull: true },
                    createdAt: { type: Sequelize.DATE, allowNull: false },
                },
                { transaction }
            );
            await queryInterface.addIndex('ScoreboardAuditLogs', ['placeId', 'createdAt'], {
                name: 'scoreboard_audit_place_created',
                transaction,
            });
        });
    },

    async down(queryInterface) {
        for (const table of [
            'ScoreboardAuditLogs',
            'ScoreboardGameParticipants',
            'ScoreboardGames',
            'ScoreboardTournamentPlayers',
            'ScoreboardTournaments',
            'ScoreboardLeaderboards',
            'ScoreboardPlacePlayers',
            'ScoreboardPlayers',
            'ScoreboardPlaces',
        ]) {
            await queryInterface.dropTable(table);
        }
    },
};

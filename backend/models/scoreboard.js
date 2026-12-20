'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class ScoreboardPlace extends Model {}
    class ScoreboardPlayer extends Model {}
    class ScoreboardLeaderboard extends Model {}
    class ScoreboardTournament extends Model {}
    class ScoreboardTournamentPlayer extends Model {}
    class ScoreboardGame extends Model {}
    class ScoreboardGameParticipant extends Model {}
    class ScoreboardAuditLog extends Model {}
    class ScoreboardChallenge extends Model {}
    class ScoreboardDeck extends Model {}
    class ScoreboardPushSubscription extends Model {}

    ScoreboardPlace.init(
        {
            slug: { type: DataTypes.STRING(80), allowNull: false, unique: true },
            name: { type: DataTypes.STRING(120), allowNull: false },
            description: { type: DataTypes.TEXT, allowNull: true },
            location: { type: DataTypes.STRING(200), allowNull: true },
            active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
            createdById: { type: DataTypes.INTEGER, allowNull: true },
        },
        { sequelize, modelName: 'ScoreboardPlace', tableName: 'ScoreboardPlaces' }
    );

    ScoreboardPlayer.init(
        {
            username: { type: DataTypes.STRING(40), allowNull: false, unique: true },
            firstName: { type: DataTypes.STRING(60), allowNull: false },
            lastName: { type: DataTypes.STRING(60), allowNull: false, defaultValue: '' },
            userId: { type: DataTypes.INTEGER, allowNull: true, unique: true },
            createdById: { type: DataTypes.INTEGER, allowNull: true },
        },
        { sequelize, modelName: 'ScoreboardPlayer', tableName: 'ScoreboardPlayers' }
    );

    ScoreboardLeaderboard.init(
        {
            placeId: { type: DataTypes.INTEGER, allowNull: false },
            slug: { type: DataTypes.STRING(80), allowNull: false },
            name: { type: DataTypes.STRING(120), allowNull: false },
            description: { type: DataTypes.TEXT, allowNull: true },
            gameType: { type: DataTypes.STRING(40), allowNull: false },
            format: { type: DataTypes.STRING(40), allowNull: false },
            defaultShape: { type: DataTypes.STRING(10), allowNull: false },
            tags: {
                type: DataTypes.ARRAY(DataTypes.STRING(40)),
                allowNull: false,
                defaultValue: [],
            },
            mode: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'competitive' },
            pointsConfig: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
            active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
            createdById: { type: DataTypes.INTEGER, allowNull: true },
        },
        { sequelize, modelName: 'ScoreboardLeaderboard', tableName: 'ScoreboardLeaderboards' }
    );

    ScoreboardTournament.init(
        {
            leaderboardId: { type: DataTypes.INTEGER, allowNull: false },
            name: { type: DataTypes.STRING(120), allowNull: false },
            kind: { type: DataTypes.STRING(40), allowNull: false },
            status: { type: DataTypes.STRING(12), allowNull: false, defaultValue: 'draft' },
            currentRound: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
            roundEndsAt: { type: DataTypes.DATE, allowNull: true },
            startsAt: { type: DataTypes.DATE, allowNull: false },
            finishedAt: { type: DataTypes.DATE, allowNull: true },
            notes: { type: DataTypes.TEXT, allowNull: true },
            meta: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
            createdById: { type: DataTypes.INTEGER, allowNull: true },
        },
        { sequelize, modelName: 'ScoreboardTournament', tableName: 'ScoreboardTournaments' }
    );

    ScoreboardTournamentPlayer.init(
        {
            tournamentId: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true },
            playerId: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true },
            dropped: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
            meta: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        },
        {
            sequelize,
            modelName: 'ScoreboardTournamentPlayer',
            tableName: 'ScoreboardTournamentPlayers',
        }
    );

    ScoreboardGame.init(
        {
            leaderboardId: { type: DataTypes.INTEGER, allowNull: false },
            tournamentId: { type: DataTypes.INTEGER, allowNull: true },
            round: { type: DataTypes.INTEGER, allowNull: true },
            tableNumber: { type: DataTypes.INTEGER, allowNull: true },
            shape: { type: DataTypes.STRING(10), allowNull: false },
            status: { type: DataTypes.STRING(12), allowNull: false, defaultValue: 'completed' },
            playedAt: { type: DataTypes.DATE, allowNull: false },
            notes: { type: DataTypes.TEXT, allowNull: true },
            meta: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
            createdById: { type: DataTypes.INTEGER, allowNull: true },
        },
        { sequelize, modelName: 'ScoreboardGame', tableName: 'ScoreboardGames' }
    );

    ScoreboardGameParticipant.init(
        {
            gameId: { type: DataTypes.INTEGER, allowNull: false },
            playerId: { type: DataTypes.INTEGER, allowNull: false },
            team: { type: DataTypes.INTEGER, allowNull: true },
            placement: { type: DataTypes.INTEGER, allowNull: true },
            result: { type: DataTypes.STRING(5), allowNull: true },
            score: { type: DataTypes.INTEGER, allowNull: true },
            meta: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        },
        {
            sequelize,
            modelName: 'ScoreboardGameParticipant',
            tableName: 'ScoreboardGameParticipants',
        }
    );

    ScoreboardAuditLog.init(
        {
            userId: { type: DataTypes.INTEGER, allowNull: true },
            placeId: { type: DataTypes.INTEGER, allowNull: true },
            action: { type: DataTypes.STRING(20), allowNull: false },
            entityType: { type: DataTypes.STRING(30), allowNull: false },
            entityId: { type: DataTypes.INTEGER, allowNull: true },
            summary: { type: DataTypes.STRING(200), allowNull: true },
            before: { type: DataTypes.JSONB, allowNull: true },
            after: { type: DataTypes.JSONB, allowNull: true },
        },
        {
            sequelize,
            modelName: 'ScoreboardAuditLog',
            tableName: 'ScoreboardAuditLogs',
            updatedAt: false,
        }
    );

    ScoreboardChallenge.init(
        {
            title: { type: DataTypes.STRING(120), allowNull: false },
            description: { type: DataTypes.TEXT, allowNull: true },
            metric: { type: DataTypes.STRING(30), allowNull: false },
            target: { type: DataTypes.INTEGER, allowNull: false },
            gameType: { type: DataTypes.STRING(40), allowNull: true },
            leaderboardId: { type: DataTypes.INTEGER, allowNull: true },
            startsAt: { type: DataTypes.DATE, allowNull: false },
            endsAt: { type: DataTypes.DATE, allowNull: false },
            createdById: { type: DataTypes.INTEGER, allowNull: true },
        },
        { sequelize, modelName: 'ScoreboardChallenge', tableName: 'ScoreboardChallenges' }
    );

    ScoreboardDeck.init(
        {
            playerId: { type: DataTypes.INTEGER, allowNull: false },
            gameType: { type: DataTypes.STRING(40), allowNull: false },
            format: { type: DataTypes.STRING(40), allowNull: false },
            name: { type: DataTypes.STRING(120), allowNull: false },
            link: { type: DataTypes.STRING(500), allowNull: false, defaultValue: '' },
            meta: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
            archived: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        },
        { sequelize, modelName: 'ScoreboardDeck', tableName: 'ScoreboardDecks' }
    );

    ScoreboardPushSubscription.init(
        {
            userId: { type: DataTypes.INTEGER, allowNull: false },
            endpoint: { type: DataTypes.TEXT, allowNull: false, unique: true },
            keys: { type: DataTypes.JSONB, allowNull: false },
            language: { type: DataTypes.STRING(5), allowNull: false, defaultValue: 'en' },
        },
        {
            sequelize,
            modelName: 'ScoreboardPushSubscription',
            tableName: 'ScoreboardPushSubscriptions',
        }
    );

    ScoreboardPlace.hasMany(ScoreboardLeaderboard, { foreignKey: 'placeId', as: 'leaderboards' });
    ScoreboardLeaderboard.belongsTo(ScoreboardPlace, { foreignKey: 'placeId', as: 'place' });

    ScoreboardLeaderboard.hasMany(ScoreboardTournament, {
        foreignKey: 'leaderboardId',
        as: 'tournaments',
    });
    ScoreboardTournament.belongsTo(ScoreboardLeaderboard, {
        foreignKey: 'leaderboardId',
        as: 'leaderboard',
    });

    ScoreboardTournament.hasMany(ScoreboardTournamentPlayer, {
        foreignKey: 'tournamentId',
        as: 'entries',
    });
    ScoreboardTournamentPlayer.belongsTo(ScoreboardPlayer, {
        foreignKey: 'playerId',
        as: 'player',
    });

    ScoreboardLeaderboard.hasMany(ScoreboardGame, { foreignKey: 'leaderboardId', as: 'games' });
    ScoreboardGame.belongsTo(ScoreboardLeaderboard, {
        foreignKey: 'leaderboardId',
        as: 'leaderboard',
    });
    ScoreboardTournament.hasMany(ScoreboardGame, { foreignKey: 'tournamentId', as: 'games' });
    ScoreboardGame.belongsTo(ScoreboardTournament, {
        foreignKey: 'tournamentId',
        as: 'tournament',
    });

    ScoreboardGame.hasMany(ScoreboardGameParticipant, {
        foreignKey: 'gameId',
        as: 'participants',
    });
    ScoreboardGameParticipant.belongsTo(ScoreboardGame, { foreignKey: 'gameId', as: 'game' });
    ScoreboardGameParticipant.belongsTo(ScoreboardPlayer, {
        foreignKey: 'playerId',
        as: 'player',
    });

    return {
        ScoreboardDeck,
        ScoreboardPushSubscription,
        ScoreboardPlace,
        ScoreboardPlayer,
        ScoreboardLeaderboard,
        ScoreboardTournament,
        ScoreboardTournamentPlayer,
        ScoreboardGame,
        ScoreboardGameParticipant,
        ScoreboardAuditLog,
        ScoreboardChallenge,
    };
};

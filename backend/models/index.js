'use strict';

const Sequelize = require('sequelize');
const env = process.env.NODE_ENV || 'development';
const config = require('../config/config')[env];
const sequelize = new Sequelize(config.database, config.username, config.password, config);
const User = require('./user')(sequelize, Sequelize.DataTypes);
const GameFinderGame = require('./gameFinderGame')(sequelize, Sequelize.DataTypes);
const GameFinderMetric = require('./gameFinderMetric')(sequelize, Sequelize.DataTypes);
const scoreboardModels = require('./scoreboard')(sequelize, Sequelize.DataTypes);

scoreboardModels.ScoreboardPlayer.belongsTo(User, { foreignKey: 'userId', as: 'user' });

module.exports = {
    sequelize,
    Sequelize,
    User,
    GameFinderGame,
    GameFinderMetric,
    ...scoreboardModels,
};

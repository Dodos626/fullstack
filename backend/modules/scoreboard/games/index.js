const mtg = require('./mtg');
const fab = require('./fab');
const boardgame = require('./boardgame');
const { parseMeta, fieldsForFormat } = require('./fields');

// To add a game: create a definition file next to this one and add it to this list.
const definitions = [mtg, fab, boardgame];

const SHAPES = ['1v1', 'ffa', 'teams', 'coop'];
const registry = new Map(definitions.map((definition) => [definition.id, definition]));

const getGame = (gameType) => registry.get(gameType) || null;

const getFormat = (gameType, format) =>
    getGame(gameType)?.formats.find((entry) => entry.id === format) || null;

const listGames = () => definitions;

module.exports = { SHAPES, getGame, getFormat, listGames, parseMeta, fieldsForFormat };

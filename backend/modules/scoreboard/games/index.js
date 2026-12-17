const mtg = require('./mtg');
const fab = require('./fab');
const ti4 = require('./twilight-imperium');
const dune = require('./dune-imperium');
const catan = require('./catan');
const boardgame = require('./boardgame');
const { parseMeta, fieldsForFormat, allowedOptions, exclusiveErrors } = require('./fields');

// To add a game: create a definition file next to this one and add it to this list.
// A format with `scored` is decided by each player's score (victory points) instead of a
// finishing order; `scored.ties` is 'shared' (equal scores share a place) or 'tiebreak'
// (equal scores are split by the game's tiebreak rule, entered as the order).
const definitions = [mtg, fab, ti4, dune, catan, boardgame];

const SHAPES = ['1v1', 'ffa', 'teams', 'coop'];
const registry = new Map(definitions.map((definition) => [definition.id, definition]));

const getGame = (gameType) => registry.get(gameType) || null;

const getFormat = (gameType, format) =>
    getGame(gameType)?.formats.find((entry) => entry.id === format) || null;

const listGames = () => definitions;

// Game shapes a leaderboard records. A leaderboard plays its own rules (Commander casual is
// always free-for-all, Catan always free-for-all, FaB always 1v1); only formats marked
// `flexible` (generic board games) let each game pick. Uprising keeps both its modes.
const shapesFor = (leaderboard) => {
    const format = getFormat(leaderboard.gameType, leaderboard.format);
    if (!format) {
        return [];
    }
    if (format.flexible || format.tournament?.table?.teams) {
        return format.shapes;
    }
    return format.shapes.includes(leaderboard.defaultShape)
        ? [leaderboard.defaultShape]
        : [format.defaultShape];
};

// Tournament types offered on a leaderboard of this format.
const tournamentKindsFor = (gameType, format) =>
    (getGame(gameType)?.tournamentKinds || []).filter(
        (kind) => !kind.formats || kind.formats.includes(format)
    );

// Structures and scoring systems that fit a format. Score-decided board games play
// multiplayer tables with VP scoring; 1v1-only games play Swiss; multiplayer card games
// (Commander) play pods.
const tournamentRulesFor = (gameType, format) => {
    const definition = getFormat(gameType, format);
    if (!definition) {
        return { structures: ['manual'], scoring: [], shapes: [] };
    }
    if (definition.tournament?.table) {
        return {
            structures: ['tables', 'manual'],
            scoring: ['vp'],
            shapes: Object.keys(definition.tournament.table),
        };
    }
    const shapes = definition.shapes;
    // Magic Commander plays pods; Magic 1v1 plays Swiss or draft; others by their shapes.
    const commander = gameType === 'mtg' && definition.defaultShape === 'ffa';
    const duel = shapes.includes('1v1') && gameType !== 'boardgame' && !commander;
    const structures = [
        ...(duel ? ['swiss'] : []),
        ...(gameType === 'mtg' && !commander ? ['draft'] : []),
        ...(duel ? ['roundrobin', 'elimination', 'double'] : []),
        ...(shapes.includes('ffa') && (gameType !== 'mtg' || commander) ? ['pods'] : []),
        'manual',
    ];
    const scoring = [
        ...(structures.includes('swiss') || structures.includes('draft')
            ? [gameType === 'fab' ? 'fab' : 'mtr']
            : []),
        ...(structures.includes('pods')
            ? gameType === 'mtg'
                ? ['cedh', 'placement']
                : ['placement']
            : []),
    ];
    return { structures, scoring, shapes: [] };
};

module.exports = {
    SHAPES,
    getGame,
    getFormat,
    listGames,
    shapesFor,
    tournamentKindsFor,
    tournamentRulesFor,
    parseMeta,
    fieldsForFormat,
    allowedOptions,
    exclusiveErrors,
};

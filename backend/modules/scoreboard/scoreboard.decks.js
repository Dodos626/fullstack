const { z } = require('zod');
const { getGame, getFormat, listGames, parseMeta } = require('./games');
const { HttpError } = require('./scoreboard.errors');

// Saved decks follow each format's `deck` definition in the game registry:
// { fields: participant field keys a deck stores, label: keys that name it }. The first
// label field is required (commander, hero, deck name, faction, leader).

const deckRules = (gameType, format) => getFormat(gameType, format)?.deck || null;

// Formats that take saved decks, as { gameType, format } pairs (legacy formats included).
const deckFormats = () =>
    listGames().flatMap((game) =>
        game.formats
            .filter((format) => format.deck)
            .map((format) => ({ gameType: game.id, format: format.id }))
    );

const canManageDecks = (user, player) =>
    Boolean(
        user &&
        (['admin', 'scoreboard_admin'].includes(user.role) ||
            (player?.userId && player.userId === user.id))
    );

// Decklist sites are linked, never imported. Only https links.
const linkSchema = z
    .string()
    .trim()
    .max(500)
    .refine((value) => value === '' || /^https:\/\/[^\s/]+\.[^\s]+$/i.test(value), {
        message: 'Use an https:// link',
    });

const deckSchema = z.object({
    gameType: z.string().trim().min(1).max(40),
    format: z.string().trim().min(1).max(40),
    name: z.string().trim().max(120).default(''),
    link: linkSchema.default(''),
    meta: z.record(z.string(), z.unknown()),
    archived: z.boolean().default(false),
});

const normalizeDeck = (input) => {
    const data = deckSchema.parse(input);
    const rules = deckRules(data.gameType, data.format);
    if (!rules) throw new HttpError(400, 'This format has no saved decks');
    const fields = getGame(data.gameType).participantFields.filter((field) =>
        rules.fields.includes(field.key)
    );
    const parsed = parseMeta(fields, data.format, data.meta);
    if (parsed.errors.length) throw new HttpError(400, parsed.errors.join(', '));
    if (!parsed.meta[rules.label[0]]) {
        throw new HttpError(400, `Choose a ${rules.label[0]}`);
    }
    // `name` is only the optional nickname; without one the deck shows its identity (commander,
    // hero, faction…), so changing that later renames the deck too.
    return { ...data, meta: parsed.meta };
};

const identityName = (gameType, format, meta = {}) =>
    (deckRules(gameType, format)?.label || ['commander', 'partner', 'hero'])
        .map((key) => meta[key])
        .filter(Boolean)
        .join(' + ');

const deckLabel = (deck) => deck.name || identityName(deck.gameType, deck.format, deck.meta);

const deckMatches = (deck, playerId, leaderboard) =>
    deck.playerId === playerId &&
    deck.gameType === leaderboard.gameType &&
    deck.format === leaderboard.format;

const normalized = (value) =>
    Array.isArray(value)
        ? JSON.stringify([...new Set(value)].sort())
        : typeof value === 'string'
          ? value.trim()
          : (value ?? '');

// Whether a recorded match still has the deck's identity (every stored deck field equal).
const sameDeckIdentity = (gameType, format, a = {}, b = {}) =>
    (deckRules(gameType, format)?.fields || []).every(
        (key) => normalized(a[key]) === normalized(b[key])
    );

const assertDeckSelection = (deck, participant, leaderboard, previous = []) => {
    if (!deck || !deckMatches(deck, participant.playerId, leaderboard))
        throw new HttpError(400, 'Saved deck must belong to this player and format');
    const { gameType, format } = leaderboard;
    const historical = previous.some(
        (row) =>
            row.playerId === participant.playerId &&
            row.meta?.savedDeckId === deck.id &&
            sameDeckIdentity(gameType, format, row.meta, participant.meta)
    );
    if (historical) return;
    if (deck.archived)
        throw new HttpError(400, 'Choose an active deck or record the details yourself');
    if (!sameDeckIdentity(gameType, format, deck.meta, participant.meta))
        throw new HttpError(
            400,
            'The selected deck has changed. Select it again or choose another'
        );
};

module.exports = {
    deckRules,
    deckFormats,
    canManageDecks,
    normalizeDeck,
    identityName,
    deckLabel,
    deckMatches,
    sameDeckIdentity,
    assertDeckSelection,
};

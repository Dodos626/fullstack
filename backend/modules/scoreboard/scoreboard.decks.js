const { z } = require('zod');
const { getGame, parseMeta } = require('./games');
const { HttpError } = require('./scoreboard.errors');

const canManageDecks = (user, player) =>
    Boolean(
        user &&
        (['admin', 'scoreboard_admin'].includes(user.role) ||
            (player?.userId && player.userId === user.id))
    );
const deckSchema = z.object({
    gameType: z.enum(['mtg', 'fab']),
    format: z.enum(['commander', 'cc', 'blitz']),
    name: z.string().trim().max(120).default(''),
    meta: z.record(z.string(), z.unknown()),
    archived: z.boolean().default(false),
});
const normalizeDeck = (input) => {
    const data = deckSchema.parse(input);
    if ((data.gameType === 'mtg') !== (data.format === 'commander')) {
        throw new HttpError(400, 'Invalid deck format');
    }
    const fields = getGame(data.gameType).participantFields.filter((f) =>
        ['commander', 'partner', 'hero', 'colors'].includes(f.key)
    );
    const parsed = parseMeta(fields, data.format, data.meta);
    if (parsed.errors.length) throw new HttpError(400, parsed.errors.join(', '));
    const identity = parsed.meta[data.gameType === 'mtg' ? 'commander' : 'hero'];
    if (!identity) throw new HttpError(400, 'Choose a commander or hero');
    // `name` is only the optional nickname; without one the deck shows its commander or hero,
    // so changing them later renames the deck too.
    return { ...data, meta: parsed.meta };
};
const deckLabel = (deck) =>
    deck.name ||
    [deck.meta?.commander || deck.meta?.hero, deck.meta?.partner].filter(Boolean).join(' + ');
const deckMatches = (deck, playerId, leaderboard) =>
    deck.playerId === playerId &&
    deck.gameType === leaderboard.gameType &&
    deck.format === leaderboard.format;
const sameDeckIdentity = (gameType, a = {}, b = {}) => {
    const keys = gameType === 'mtg' ? ['commander', 'partner'] : ['hero'];
    if (!keys.every((key) => (a[key] || '').trim() === (b[key] || '').trim())) return false;
    return (
        gameType !== 'mtg' ||
        JSON.stringify([...new Set(a.colors || [])].sort()) ===
            JSON.stringify([...new Set(b.colors || [])].sort())
    );
};
const assertDeckSelection = (deck, participant, leaderboard, previous = []) => {
    if (!deck || !deckMatches(deck, participant.playerId, leaderboard))
        throw new HttpError(400, 'Saved deck must belong to this player and format');
    const historical = previous.some(
        (row) =>
            row.playerId === participant.playerId &&
            row.meta?.savedDeckId === deck.id &&
            sameDeckIdentity(leaderboard.gameType, row.meta, participant.meta)
    );
    if (historical) return;
    if (deck.archived)
        throw new HttpError(400, 'Choose an active deck or record an unsaved commander or hero');
    if (!sameDeckIdentity(leaderboard.gameType, deck.meta, participant.meta))
        throw new HttpError(
            400,
            'The selected deck has changed. Select it again or choose another commander or hero'
        );
};
module.exports = {
    canManageDecks,
    normalizeDeck,
    deckLabel,
    deckMatches,
    sameDeckIdentity,
    assertDeckSelection,
};

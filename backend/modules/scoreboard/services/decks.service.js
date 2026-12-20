const { ScoreboardDeck, ScoreboardPlayer, sequelize } = require('../../../models');
const { canManageDecks, deckLabel, normalizeDeck } = require('../scoreboard.decks');
const { HttpError, notFound } = require('../scoreboard.errors');
const { audit, isEditor } = require('./shared');

// Completed matches and wins per saved deck, counted in the database. Visitors and
// non-editors only count leaderboards that are still active.
const deckRecords = async (playerId, viewer) => {
    const rows = await sequelize.query(
        `SELECT (p.meta->>'savedDeckId')::int AS "deckId",
                COUNT(*)::int AS games,
                COUNT(*) FILTER (WHERE p.result = 'win')::int AS wins
         FROM "ScoreboardGameParticipants" p
         JOIN "ScoreboardGames" g ON g.id = p."gameId" AND g.status = 'completed'
         JOIN "ScoreboardLeaderboards" l ON l.id = g."leaderboardId"
         WHERE p."playerId" = :playerId
           AND p.meta->>'savedDeckId' ~ '^[0-9]+$'
           ${isEditor(viewer) ? '' : 'AND l.active = true'}
         GROUP BY 1`,
        { replacements: { playerId }, type: sequelize.QueryTypes.SELECT }
    );
    return new Map(rows.map((row) => [row.deckId, row]));
};

const listDecks = async (playerId, viewer) => {
    const player = await ScoreboardPlayer.findByPk(playerId);
    if (!player) throw notFound('Player');
    const [decks, records] = await Promise.all([
        ScoreboardDeck.findAll({ where: { playerId } }),
        deckRecords(playerId, viewer),
    ]);
    return {
        canManage: canManageDecks(viewer, player),
        decks: decks
            .map((deck) => {
                const { games = 0, wins = 0 } = records.get(deck.id) || {};
                return {
                    ...deck.get({ plain: true }),
                    label: deckLabel(deck),
                    games,
                    wins,
                    winRate: games ? Math.round((wins / games) * 100) : 0,
                };
            })
            .sort(
                (a, b) => Number(a.archived) - Number(b.archived) || a.label.localeCompare(b.label)
            ),
    };
};
const saveDeck = async (req, playerId, id, input) =>
    sequelize.transaction(async (transaction) => {
        const player = await ScoreboardPlayer.findByPk(playerId, { transaction });
        if (!player) throw notFound('Player');
        if (!canManageDecks(req.user, player))
            throw new HttpError(403, 'Only the player or an admin can manage these decks');
        const data = normalizeDeck(input);
        let deck;
        if (id) {
            deck = await ScoreboardDeck.findOne({
                where: { id, playerId },
                transaction,
                lock: true,
            });
            if (!deck) throw notFound('Deck');
            if (deck.gameType !== data.gameType || deck.format !== data.format)
                throw new HttpError(400, 'A saved deck keeps its game and format');
            await deck.update(data, { transaction });
        } else {
            deck = await ScoreboardDeck.create({ ...data, playerId }, { transaction });
        }
        await audit(req, transaction, {
            action: id ? 'update' : 'create',
            entityType: 'deck',
            entityId: deck.id,
            summary: deckLabel(deck),
        });
        return { ...deck.get({ plain: true }), label: deckLabel(deck) };
    });
module.exports = { listDecks, saveDeck };

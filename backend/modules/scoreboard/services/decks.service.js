const { Op } = require('sequelize');
const { ScoreboardDeck, ScoreboardGame, ScoreboardPlayer, sequelize } = require('../../../models');
const { canManageDecks, deckLabel, identityName, normalizeDeck } = require('../scoreboard.decks');
const { HttpError, notFound } = require('../scoreboard.errors');
const { audit, gameIncludes, isEditor, serializeGame } = require('./shared');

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

// Month key in the club's time zone (Athens), e.g. "2026-12".
const monthOf = (date) =>
    new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Athens',
        year: 'numeric',
        month: '2-digit',
    })
        .format(new Date(date))
        .slice(0, 7);

// The result against one opponent: the match result in 1v1 and teams, finishing order in
// free-for-all games (ahead = win, same place = draw).
const versus = (game, self, opponent, outcome) => {
    if (game.shape !== 'ffa' || self.placement == null || opponent.placement == null) {
        return outcome;
    }
    if (self.placement === opponent.placement) return 'draw';
    return self.placement < opponent.placement ? 'win' : 'loss';
};

// One saved deck: its record, results per month, matchups against the decks it met and the
// latest matches. Visitors only see games on active leaderboards.
const getDeck = async (playerId, deckId, viewer) => {
    const deck = await ScoreboardDeck.findOne({ where: { id: deckId, playerId } });
    if (!deck) throw notFound('Deck');
    const player = await ScoreboardPlayer.findByPk(playerId);
    const ids = (
        await sequelize.query(
            `SELECT g.id FROM "ScoreboardGames" g
             JOIN "ScoreboardGameParticipants" p ON p."gameId" = g.id
             JOIN "ScoreboardLeaderboards" l ON l.id = g."leaderboardId"
             WHERE g.status = 'completed' AND p."playerId" = :playerId
               AND p.meta->>'savedDeckId' = :deckId
               ${isEditor(viewer) ? '' : 'AND l.active = true'}`,
            {
                replacements: { playerId, deckId: String(deckId) },
                type: sequelize.QueryTypes.SELECT,
            }
        )
    ).map((row) => row.id);
    const games = ids.length
        ? await ScoreboardGame.findAll({
              where: { id: { [Op.in]: ids } },
              include: gameIncludes(),
              order: [
                  ['playedAt', 'ASC'],
                  ['id', 'ASC'],
              ],
          })
        : [];

    const record = { games: 0, wins: 0, draws: 0, losses: 0 };
    const months = new Map();
    const matchups = new Map();
    for (const game of games) {
        const self = game.participants.find((entry) => entry.playerId === playerId);
        if (!self?.result) continue;
        const outcome = ['win', 'draw'].includes(self.result) ? self.result : 'loss';
        const tally = (row, result = outcome) => {
            row.games += 1;
            row[{ win: 'wins', draw: 'draws', loss: 'losses' }[result]] += 1;
        };
        tally(record);
        const month = monthOf(game.playedAt);
        if (!months.has(month))
            months.set(month, { month, games: 0, wins: 0, draws: 0, losses: 0 });
        tally(months.get(month));
        // Matchups: each opponent's deck (its name or identity). In a pod or free-for-all,
        // finishing ahead of that player counts as a win against their deck.
        const opponents = game.participants.filter(
            (entry) =>
                entry.playerId !== playerId &&
                game.shape !== 'coop' &&
                (game.shape !== 'teams' || entry.team !== self.team)
        );
        for (const opponent of opponents) {
            const name = identityName(
                game.leaderboard.gameType,
                game.leaderboard.format,
                opponent.meta
            );
            if (!name) continue;
            if (!matchups.has(name))
                matchups.set(name, { name, games: 0, wins: 0, draws: 0, losses: 0 });
            tally(matchups.get(name), versus(game, self, opponent, outcome));
        }
    }
    const rate = (row) => (row.games ? Math.round((row.wins / row.games) * 1000) / 10 : 0);
    const withRate = (row) => ({ ...row, winRate: rate(row) });
    // Best and worst need at least two matches against a deck to mean anything.
    const ranked = [...matchups.values()].map(withRate).filter((row) => row.games >= 2);
    const byRate = (a, b) => b.winRate - a.winRate || b.games - a.games;
    const best = ranked.filter((row) => row.winRate >= 50).sort(byRate);
    const worst = ranked.filter((row) => row.winRate < 50).sort((a, b) => byRate(b, a));

    return {
        canManage: canManageDecks(viewer, player),
        player: { id: player.id, username: player.username, displayName: player.displayName },
        deck: { ...deck.get({ plain: true }), label: deckLabel(deck) },
        record: withRate(record),
        months: [...months.values()].map(withRate),
        matchups: [...matchups.values()].map(withRate).sort((a, b) => b.games - a.games),
        best: best.slice(0, 3),
        worst: worst.slice(0, 3),
        recentGames: games
            .slice(-10)
            .reverse()
            .map((game) => serializeGame(game)),
    };
};

module.exports = { listDecks, saveDeck, getDeck };

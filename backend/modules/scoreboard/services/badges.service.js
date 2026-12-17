const { ScoreboardTournament, ScoreboardLeaderboard } = require('../../../models');
const { computeBadges, tournamentResult } = require('../scoreboard.badges');
const { isEditor, loadStatGames, attachPlayers } = require('./shared');
const { getTournament } = require('./tournaments.service');

// Finished tournaments the viewer can see, reduced to what the badges need.
const loadTournamentResults = async (viewer) => {
    const finished = await ScoreboardTournament.findAll({
        where: { status: 'finished' },
        attributes: ['id'],
        include: [
            {
                model: ScoreboardLeaderboard,
                as: 'leaderboard',
                attributes: ['id'],
                ...(isEditor(viewer) ? {} : { where: { active: true } }),
            },
        ],
    });
    const details = await Promise.all(
        finished.map((tournament) => getTournament(tournament.id, viewer).catch(() => null))
    );
    return details.filter(Boolean).map(tournamentResult);
};

// Badges each player earned with this game: in the history with it, and not without it
// (a game dated in the past must not announce badges the player already had).
const newBadgesForGame = async (gameId, viewer) => {
    const clubGames = await loadStatGames({});
    const game = clubGames.find((entry) => entry.id === gameId);
    if (!game) {
        return [];
    }
    const others = clubGames.filter((entry) => entry.id !== gameId);
    const earned = game.participants
        .filter((participant) => participant.result)
        .map((participant) => {
            const playerId = participant.playerId;
            const ownGames = (games) =>
                games.filter((entry) =>
                    entry.participants.some((item) => item.playerId === playerId)
                );
            const tierKey = (badge) => `${badge.id}:${badge.tier}`;
            const before = new Set(
                computeBadges(ownGames(others), playerId, { allGames: others }).history.map(tierKey)
            );
            const badges = computeBadges(ownGames(clubGames), playerId, { allGames: clubGames })
                .history.filter((badge) => !before.has(tierKey(badge)))
                .map(({ id, tier, icon, group, context }) => ({
                    id,
                    tier,
                    icon,
                    group,
                    ...(context ? { context } : {}),
                }));
            return { playerId, badges };
        })
        .filter((entry) => entry.badges.length);
    return attachPlayers(earned, { viewer });
};

module.exports = { loadTournamentResults, newBadgesForGame };

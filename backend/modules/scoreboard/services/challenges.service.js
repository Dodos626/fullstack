const { Op } = require('sequelize');
const { sequelize, ScoreboardChallenge, ScoreboardLeaderboard } = require('../../../models');
const {
    computeChallengeProgress,
    statusOf,
    METRIC_GAME_TYPES,
} = require('../scoreboard.challenges');
const { HttpError, notFound } = require('../scoreboard.errors');
const { isEditor, loadStatGames, attachPlayers, audit, plain } = require('./shared');

const TOP = 3;

const serializeChallenge = (challenge, leaderboard) => ({
    id: challenge.id,
    title: challenge.title,
    description: challenge.description,
    metric: challenge.metric,
    target: challenge.target,
    gameType: challenge.gameType,
    leaderboardId: challenge.leaderboardId,
    leaderboard: leaderboard
        ? { id: leaderboard.id, slug: leaderboard.slug, name: leaderboard.name }
        : null,
    startsAt: challenge.startsAt,
    endsAt: challenge.endsAt,
    status: statusOf(challenge),
    createdById: challenge.createdById ?? null,
});

// Completed games in any challenge's date range, on leaderboards the viewer can see.
const loadGamesFor = async (challenges, viewer) => {
    if (!challenges.length) {
        return [];
    }
    const from = new Date(Math.min(...challenges.map((entry) => new Date(entry.startsAt))));
    const to = new Date(Math.max(...challenges.map((entry) => new Date(entry.endsAt))));
    const games = await loadStatGames({ playedAt: { [Op.between]: [from, to] } });
    if (isEditor(viewer)) {
        return games;
    }
    const active = await ScoreboardLeaderboard.findAll({
        where: { active: true },
        attributes: ['id'],
    });
    const ids = new Set(active.map((leaderboard) => leaderboard.id));
    return games.filter((game) => ids.has(game.leaderboardId));
};

const leaderboardsById = async (challenges) => {
    const ids = [...new Set(challenges.map((entry) => entry.leaderboardId).filter(Boolean))];
    const leaderboards = ids.length
        ? await ScoreboardLeaderboard.findAll({
              where: { id: { [Op.in]: ids } },
              attributes: ['id', 'slug', 'name'],
          })
        : [];
    return new Map(leaderboards.map((leaderboard) => [leaderboard.id, leaderboard]));
};

// Challenges that have not ended (or every one with `all`), each with the leaders and,
// when given, one player's own progress.
const listChallenges = async (viewer, { all = false, playerId } = {}) => {
    const challenges = await ScoreboardChallenge.findAll({
        where: all ? {} : { endsAt: { [Op.gte]: new Date() } },
        order: [
            ['endsAt', all ? 'DESC' : 'ASC'],
            ['id', 'ASC'],
        ],
    });
    const [games, leaderboards] = await Promise.all([
        loadGamesFor(challenges, viewer),
        leaderboardsById(challenges),
    ]);

    return Promise.all(
        challenges.map(async (challenge) => {
            const progress = computeChallengeProgress(challenge, games);
            const mine = playerId ? progress.find((row) => row.playerId === playerId) : null;
            return {
                ...serializeChallenge(challenge, leaderboards.get(challenge.leaderboardId)),
                players: progress.length,
                completedCount: progress.filter((row) => row.completed).length,
                top: await attachPlayers(progress.slice(0, TOP), { viewer }),
                mine: playerId ? mine || { playerId, value: 0, completed: false } : null,
            };
        })
    );
};

const getChallenge = async (id, viewer) => {
    const challenge = await ScoreboardChallenge.findByPk(id);
    if (!challenge) {
        throw notFound('Challenge');
    }
    const [games, leaderboards] = await Promise.all([
        loadGamesFor([challenge], viewer),
        leaderboardsById([challenge]),
    ]);
    const progress = computeChallengeProgress(challenge, games);
    return {
        ...serializeChallenge(challenge, leaderboards.get(challenge.leaderboardId)),
        progress: await attachPlayers(progress, { viewer }),
    };
};

// Challenges this player has completed, for their profile.
const completedChallenges = async (playerId, viewer) => {
    const challenges = await ScoreboardChallenge.findAll({
        where: { startsAt: { [Op.lte]: new Date() } },
        order: [['endsAt', 'DESC']],
    });
    const games = (await loadGamesFor(challenges, viewer)).filter((game) =>
        game.participants.some((entry) => entry.playerId === playerId)
    );
    return challenges
        .map((challenge) => {
            const row = computeChallengeProgress(challenge, games).find(
                (entry) => entry.playerId === playerId
            );
            return row?.completed
                ? {
                      id: challenge.id,
                      title: challenge.title,
                      metric: challenge.metric,
                      target: challenge.target,
                      completedAt: row.completedAt,
                  }
                : null;
        })
        .filter(Boolean);
};

const assertConsistent = async (input, transaction) => {
    if (new Date(input.endsAt) <= new Date(input.startsAt)) {
        throw new HttpError(400, 'The challenge must end after it starts');
    }
    const only = METRIC_GAME_TYPES[input.metric];
    if (only && input.gameType && input.gameType !== only) {
        throw new HttpError(400, 'That goal does not fit this game');
    }
    if (input.leaderboardId) {
        const leaderboard = await ScoreboardLeaderboard.findByPk(input.leaderboardId, {
            transaction,
        });
        if (!leaderboard) {
            throw notFound('Leaderboard');
        }
        if (input.gameType && leaderboard.gameType !== input.gameType) {
            throw new HttpError(400, 'The leaderboard is for a different game');
        }
    }
};

const createChallenge = async (req, input) => {
    const id = await sequelize.transaction(async (transaction) => {
        await assertConsistent(input, transaction);
        const challenge = await ScoreboardChallenge.create(
            { ...input, createdById: req.user.id },
            { transaction }
        );
        await audit(req, transaction, {
            action: 'create',
            entityType: 'challenge',
            entityId: challenge.id,
            summary: challenge.title,
            after: plain(challenge),
        });
        return challenge.id;
    });
    return getChallenge(id, req.user);
};

const updateChallenge = async (req, id, input) => {
    await sequelize.transaction(async (transaction) => {
        const challenge = await ScoreboardChallenge.findByPk(id, { transaction });
        if (!challenge) {
            throw notFound('Challenge');
        }
        const before = plain(challenge);
        await assertConsistent({ ...before, ...input }, transaction);
        await challenge.update(input, { transaction });
        await audit(req, transaction, {
            action: 'update',
            entityType: 'challenge',
            entityId: challenge.id,
            summary: challenge.title,
            before,
            after: plain(challenge),
        });
    });
    return getChallenge(id, req.user);
};

const deleteChallenge = async (req, id) =>
    sequelize.transaction(async (transaction) => {
        const challenge = await ScoreboardChallenge.findByPk(id, { transaction });
        if (!challenge) {
            throw notFound('Challenge');
        }
        await audit(req, transaction, {
            action: 'delete',
            entityType: 'challenge',
            entityId: challenge.id,
            summary: challenge.title,
            before: plain(challenge),
        });
        await challenge.destroy({ transaction });
    });

module.exports = {
    listChallenges,
    getChallenge,
    completedChallenges,
    createChallenge,
    updateChallenge,
    deleteChallenge,
};

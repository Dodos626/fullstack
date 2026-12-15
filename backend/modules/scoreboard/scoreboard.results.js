const { HttpError } = require('./scoreboard.errors');

const SHAPE_LIMITS = {
    '1v1': { min: 2, max: 2 },
    ffa: { min: 2, max: 12 },
    teams: { min: 2, max: 16 },
    coop: { min: 1, max: 12 },
};

const resultForPlacement = (placement, placements) => {
    if (placement !== 1) {
        return 'loss';
    }

    return placements.filter((value) => value === 1).length > 1 ? 'draw' : 'win';
};

const assertDistinctPlayers = (participants) => {
    const ids = participants.map((participant) => participant.playerId);

    if (new Set(ids).size !== ids.length) {
        throw new HttpError(400, 'A player can only appear once per game');
    }
};

const assertTeams = (participants) => {
    if (participants.some((participant) => !Number.isInteger(participant.team))) {
        throw new HttpError(400, 'Every player needs a team');
    }

    if (new Set(participants.map((participant) => participant.team)).size < 2) {
        throw new HttpError(400, 'A team game needs at least two teams');
    }
};

const assertDensePlacements = (placements) => {
    const max = placements.length;

    if (placements.some((value) => !Number.isInteger(value) || value < 1 || value > max)) {
        throw new HttpError(400, 'Placements must be between 1 and the number of entrants');
    }

    if (!placements.includes(1)) {
        throw new HttpError(400, 'Someone has to finish first');
    }
};

// Validates player counts and teams for a game in any status.
const validateLineup = (shape, participants) => {
    const limits = SHAPE_LIMITS[shape];

    if (!limits) {
        throw new HttpError(400, 'Unknown game shape');
    }

    if (participants.length < limits.min || participants.length > limits.max) {
        throw new HttpError(
            400,
            `This game type needs ${limits.min}${limits.max === limits.min ? '' : `-${limits.max}`} players`
        );
    }

    assertDistinctPlayers(participants);

    if (shape === 'teams') {
        assertTeams(participants);
    }
};

// Returns participants with consistent placement and result values for a completed game.
const normalizeResults = (shape, participants, { outcome } = {}) => {
    validateLineup(shape, participants);

    if (shape === 'coop') {
        if (!['win', 'loss'].includes(outcome)) {
            throw new HttpError(400, 'Choose whether the group won or lost');
        }

        return participants.map((participant) => ({
            ...participant,
            team: 1,
            placement: null,
            result: outcome,
        }));
    }

    if (shape === '1v1') {
        const [first, second] = participants;
        const results = [first.result, second.result];
        let placements;

        if (results.every(Boolean)) {
            const sorted = [...results].sort().join(',');

            if (sorted !== 'loss,win' && sorted !== 'draw,draw') {
                throw new HttpError(400, 'A 1v1 result must be a win and a loss, or a draw');
            }

            placements = results.map((result) => (result === 'loss' ? 2 : 1));
        } else {
            placements = [first.placement, second.placement];
            assertDensePlacements(placements);
        }

        return participants.map((participant, index) => ({
            ...participant,
            team: null,
            placement: placements[index],
            result: resultForPlacement(placements[index], placements),
        }));
    }

    if (shape === 'teams') {
        const teamPlacements = new Map();

        for (const participant of participants) {
            if (!Number.isInteger(participant.placement)) {
                throw new HttpError(400, 'Every team needs a placement');
            }

            const existing = teamPlacements.get(participant.team);

            if (existing !== undefined && existing !== participant.placement) {
                throw new HttpError(400, 'Players on the same team must share a placement');
            }

            teamPlacements.set(participant.team, participant.placement);
        }

        const placements = [...teamPlacements.values()];
        assertDensePlacements(placements);

        return participants.map((participant) => ({
            ...participant,
            result: resultForPlacement(participant.placement, placements),
        }));
    }

    const placements = participants.map((participant) => participant.placement);
    assertDensePlacements(placements);

    return participants.map((participant) => ({
        ...participant,
        team: null,
        result: resultForPlacement(participant.placement, placements),
    }));
};

const pointsFor = (pointsConfig, shape, participant) => {
    if (!participant.result) {
        return 0;
    }

    const config = pointsConfig || {};
    const base = Number(config.participation) || 0;

    if (shape === 'ffa' && Array.isArray(config.placement) && config.placement.length > 0) {
        return base + (Number(config.placement[participant.placement - 1]) || 0);
    }

    return base + (Number(config[participant.result]) || 0);
};

module.exports = { SHAPE_LIMITS, validateLineup, normalizeResults, pointsFor };

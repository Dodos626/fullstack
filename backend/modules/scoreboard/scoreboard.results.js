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

const assertTeamSizes = (participants, teams) => {
    if (!teams) {
        return;
    }

    const sizes = new Map();
    for (const participant of participants) {
        sizes.set(participant.team, (sizes.get(participant.team) || 0) + 1);
    }

    if (sizes.size !== teams.count || [...sizes.values()].some((size) => size !== teams.size)) {
        throw new HttpError(400, `This game is played as ${teams.count} teams of ${teams.size}`);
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

// Validates player counts and teams for a game in any status. `format` can narrow the
// player counts per shape (`players`) and fix team sizes (`teams`).
const validateLineup = (shape, participants, format) => {
    const limits = SHAPE_LIMITS[shape] && { ...SHAPE_LIMITS[shape], ...format?.players?.[shape] };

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
        assertTeamSizes(participants, format?.teams);
    }
};

// Returns participants with consistent placement and result values for a completed game.
const normalizeResults = (shape, participants, { outcome, format } = {}) => {
    validateLineup(shape, participants, format);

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

// Shared place for each score: 1 + how many scored higher (e.g. 10, 8, 8, 5 -> 1, 2, 2, 4).
const sharedPlaces = (scores) =>
    scores.map((score) => 1 + scores.filter((other) => other > score).length);

// Places for one entry per unit (player, or team in team games) from their scores.
// 'shared' ties share a place; 'tiebreak' ties keep the order the client sent, which must
// agree with the scores and give everyone a distinct place.
const placesFromScores = (scores, requested, ties) => {
    const shared = sharedPlaces(scores);

    if (ties !== 'tiebreak' || new Set(scores).size === scores.length) {
        return shared;
    }

    // Only tied players need an order; everyone else's place follows from the points.
    const tiedAt = (index) => scores.filter((other) => other === scores[index]).length > 1;
    requested = requested.map((value, index) => (tiedAt(index) ? value : shared[index]));

    if (requested.some((value) => !Number.isInteger(value))) {
        throw new HttpError(400, 'Players are tied on points: choose who wins the tiebreak');
    }

    const consistent = scores.every((score, index) => {
        const place = requested[index];
        const tied = scores.filter((other) => other === score).length;
        return place >= shared[index] && place < shared[index] + tied;
    });

    if (!consistent) {
        throw new HttpError(400, 'The order does not match the points');
    }

    if (new Set(requested).size !== requested.length) {
        throw new HttpError(400, 'This game has no ties: every place must be different');
    }

    return requested;
};

// For formats decided by score: fills in placements from each participant's score
// (team games add up their players' scores), ready for normalizeResults.
const placeByScore = (shape, participants, scored) => {
    if (participants.some((participant) => !Number.isInteger(participant.score))) {
        throw new HttpError(400, 'Enter the points of every player');
    }

    if (shape === 'teams') {
        const teams = [...new Set(participants.map((participant) => participant.team))];
        const members = (team) => participants.filter((participant) => participant.team === team);
        const places = placesFromScores(
            teams.map((team) => members(team).reduce((sum, entry) => sum + entry.score, 0)),
            teams.map((team) => members(team)[0].placement),
            scored.ties
        );
        const byTeam = new Map(teams.map((team, index) => [team, places[index]]));

        return participants.map((participant) => ({
            ...participant,
            placement: byTeam.get(participant.team),
        }));
    }

    const places = placesFromScores(
        participants.map((participant) => participant.score),
        participants.map((participant) => participant.placement),
        scored.ties
    );

    return participants.map((participant, index) => ({ ...participant, placement: places[index] }));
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

module.exports = {
    SHAPE_LIMITS,
    validateLineup,
    normalizeResults,
    placeByScore,
    sharedPlaces,
    pointsFor,
};

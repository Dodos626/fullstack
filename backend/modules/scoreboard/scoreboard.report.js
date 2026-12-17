const { HttpError } = require('./scoreboard.errors');

// Players report the result of their own tournament table from their phones; another
// player at the table (or the organiser) confirms it, which records it like the
// organiser's own entry. The report waits in `game.meta.report` while the table stays
// pending: { payload, reportedBy, reportedByUser, at, disputed?: { by, byUser, at, note } }.

const seatedIds = (game) => (game.participants || []).map((entry) => entry.playerId);

// Why `action` ('report' | 'confirm' | 'dispute') is not allowed, as [status, message],
// or null when it is. `playerId` is the viewer's own player; `organiser` runs the event.
const reportProblem = (action, { game, tournament, playerId, organiser }) => {
    if (!game.tournamentId) {
        return [400, 'Only tournament tables can be reported'];
    }
    if (tournament?.status === 'finished') {
        return [409, 'This tournament is finished'];
    }
    if (game.status === 'completed') {
        return [409, 'This table already has a result'];
    }
    const seated = playerId != null && seatedIds(game).includes(playerId);
    if (!seated && !organiser) {
        return [403, 'Only the players at this table can report its result'];
    }
    if (action === 'report') {
        return null;
    }
    const report = game.meta?.report;
    if (!report) {
        return [409, 'No result has been reported for this table yet'];
    }
    if (organiser) {
        return null;
    }
    if (report.reportedBy === playerId) {
        return [
            403,
            action === 'confirm'
                ? 'Another player at the table has to confirm your result'
                : 'You reported this result; report it again to change it',
        ];
    }
    return null;
};

const assertReport = (action, context) => {
    const problem = reportProblem(action, context);
    if (problem) {
        throw new HttpError(...problem);
    }
};

// The reported result, limited to this table: same players and game type; the round,
// table, seats, time and notes stay the organiser's.
const reportPayload = (game, input) => {
    const ids = seatedIds(game);
    const reported = input.participants.map((entry) => entry.playerId);
    if (
        input.shape !== game.shape ||
        reported.length !== ids.length ||
        new Set(reported).size !== ids.length ||
        reported.some((playerId) => !ids.includes(playerId))
    ) {
        throw new HttpError(400, 'A report has to be for the players at this table');
    }
    // eslint-disable-next-line no-unused-vars
    const { report, reportedBy, confirmedBy, confirmedByUser, ...meta } = input.meta || {};
    const seats = new Map(
        (game.participants || []).map((entry) => [entry.playerId, entry.meta?.seat])
    );
    return {
        shape: game.shape,
        status: 'completed',
        ...(input.outcome ? { outcome: input.outcome } : {}),
        round: game.round,
        tableNumber: game.tableNumber,
        playedAt: game.playedAt,
        notes: game.notes ?? null,
        meta,
        participants: input.participants.map((entry) => {
            const seat = seats.get(entry.playerId);
            const meta = { ...(entry.meta || {}) };
            delete meta.seat;
            return { ...entry, meta: seat ? { ...meta, seat } : meta };
        }),
    };
};

module.exports = { reportProblem, assertReport, reportPayload };

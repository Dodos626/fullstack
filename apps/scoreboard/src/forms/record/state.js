// Pure helpers for the record-game sheet: initial state, validation and the request body.

export const toLocalInput = (date) => {
    const value = new Date(date);
    value.setMinutes(value.getMinutes() - value.getTimezoneOffset());
    return value.toISOString().slice(0, 16);
};

// When placement points only reward the winner (Commander's 3/0/0/0, or plain win/loss),
// the order of everyone else changes nothing, so free-for-all starts in "tap the winner".
export const winnerTakesAll = (leaderboard) => {
    const placement = leaderboard?.pointsConfig?.placement;
    return !placement?.length || placement.slice(1).every((value) => value === placement[1]);
};

// Tournaments score pods by their own rules (casual placement 4/3/2/1), so they
// always ask for the full order.
export const startMode = (leaderboard, inTournament) =>
    !inTournament && winnerTakesAll(leaderboard) ? 'winner' : 'tap';

const byPlayer = (participants, value, filter = () => true) =>
    Object.fromEntries(participants.filter(filter).map((entry) => [entry.playerId, value(entry)]));

export const initialState = (game, leaderboard, inTournament) => {
    if (game) {
        const { participants } = game;
        const placed = participants.filter((entry) => entry.placement);
        return {
            leaderboardId: leaderboard.id,
            shape: game.shape,
            players: participants.map((entry) => entry.player),
            // Teams share a place, so the result step keys placements by team number.
            placements: Object.fromEntries(
                placed.map((entry) => [
                    game.shape === 'teams' ? entry.team || 1 : entry.playerId,
                    entry.placement,
                ])
            ),
            teams: byPlayer(participants, (entry) => entry.team || 1),
            scores: byPlayer(
                participants,
                (entry) => entry.score,
                (entry) => entry.score !== null && entry.score !== undefined
            ),
            participantMeta: byPlayer(participants, (entry) => entry.meta || {}),
            prefilled: {},
            outcome: game.shape === 'coop' ? participants[0]?.result : undefined,
            placeMode:
                game.status === 'completed'
                    ? 'select'
                    : startMode(leaderboard, inTournament || game.tournamentId),
            draw: game.shape === '1v1' && participants[0]?.result === 'draw',
            meta: game.meta || {},
            notes: game.notes || '',
            playedAt: toLocalInput(game.playedAt),
            round: game.round,
            tableNumber: game.tableNumber,
        };
    }

    return {
        leaderboardId: leaderboard?.id,
        shape: leaderboard?.defaultShape || '1v1',
        players: [],
        placements: {},
        teams: {},
        scores: {},
        participantMeta: {},
        prefilled: {},
        outcome: undefined,
        draw: false,
        meta: {},
        notes: '',
        playedAt: toLocalInput(new Date()),
        placeMode: startMode(leaderboard, inTournament),
    };
};

// Rematch: same players, shape and details, fresh result.
export const rematchState = (start, rematch) => ({
    ...start,
    shape: rematch.shape,
    players: rematch.participants.map((entry) => entry.player),
    participantMeta: byPlayer(rematch.participants, (entry) => entry.meta || {}),
    prefilled: byPlayer(
        rematch.participants,
        () => true,
        (entry) => Object.keys(entry.meta || {}).length
    ),
    teams: byPlayer(rematch.participants, (entry) => entry.team || 1),
    meta: rematch.meta?.title ? { title: rematch.meta.title } : {},
});

// Remembers the last leaderboard used for quick entry.
export const LAST_KEY = 'scoreboard.lastLeaderboard';

export const lastLeaderboard = (leaderboards) => {
    try {
        const id = Number(window.localStorage.getItem(LAST_KEY));
        return leaderboards.find((entry) => entry.id === id) || leaderboards[0];
    } catch {
        return leaderboards[0];
    }
};

// What is still missing before the result can be saved, or null when it is complete.
export const missingStep = (state, t) => {
    const { players, shape, placements } = state;
    const needed = shape === 'coop' ? 1 : 2;
    if (players.length === 0) {
        return t('quick.statusPickPlayers');
    }
    if (players.length < needed) {
        return t('quick.statusMorePlayers', { n: needed - players.length });
    }
    if (shape === 'coop') {
        return state.outcome ? null : t('quick.statusCoop');
    }
    if (shape === '1v1') {
        return state.draw || Object.values(placements).includes(1) ? null : t('quick.statusWinner');
    }
    if (shape === 'teams') {
        const teams = new Set(players.map((player) => state.teams[player.id] || 1));
        if (teams.size < 2) {
            return t('quick.statusTwoTeams');
        }
        const unplaced = [...teams].filter((team) => !placements[team]).length;
        return unplaced ? t('quick.statusTeams', { n: unplaced }) : null;
    }
    const unplaced = players.filter((player) => !placements[player.id]).length;
    if (!unplaced) {
        return null;
    }
    return state.placeMode === 'winner' || !Object.values(placements).includes(1)
        ? t('quick.statusWinner')
        : t('quick.statusOrder', { n: unplaced });
};

// Footer line once the result is complete, e.g. "Anna wins · 4 players".
export const resultSummary = (state, t) => {
    const { players, shape, placements, teams } = state;
    const winner = players.find((player) =>
        shape === 'teams' ? placements[teams[player.id] || 1] === 1 : placements[player.id] === 1
    );
    const isDraw =
        state.draw ||
        (shape !== 'teams' &&
            shape !== 'coop' &&
            players.length > 1 &&
            players.every((player) => placements[player.id] === 1));
    if (isDraw) {
        return t('quick.summaryDraw', { n: players.length });
    }
    if (shape === 'coop') {
        return `${t(state.outcome === 'win' ? 'game.groupWon' : 'game.groupLost')} · ${players.length}`;
    }
    return (
        winner &&
        t('quick.summary', {
            winner:
                shape === 'teams'
                    ? `${t('game.team')} ${teams[winner.id] || 1}`
                    : winner.firstName || winner.displayName,
            n: players.length,
        })
    );
};

export const buildBody = (state, status, { tournament, nextTable, game } = {}) => {
    const completed = status === 'completed';
    const participants = state.players.map((player) => {
        const team = state.shape === 'teams' ? state.teams[player.id] || 1 : null;
        const placement =
            state.shape === 'teams'
                ? (state.placements[team] ?? null)
                : state.shape === 'coop'
                  ? null
                  : (state.placements[player.id] ?? null);
        const score = state.scores[player.id];
        return {
            playerId: player.id,
            team,
            placement: completed ? placement : null,
            score: score === '' || score === undefined ? null : Number(score),
            meta: state.participantMeta[player.id] || {},
            ...(state.shape === '1v1' && completed
                ? { result: state.draw ? 'draw' : placement === 1 ? 'win' : 'loss' }
                : {}),
        };
    });

    return {
        shape: state.shape,
        status,
        ...(state.shape === 'coop' && completed ? { outcome: state.outcome } : {}),
        playedAt: new Date(state.playedAt).toISOString(),
        notes: state.notes,
        meta: state.meta,
        participants,
        ...(tournament
            ? {
                  round: state.round ?? Math.max(1, tournament.currentRound),
                  tableNumber: state.tableNumber ?? nextTable,
              }
            : game
              ? { round: game.round, tableNumber: game.tableNumber }
              : {}),
    };
};

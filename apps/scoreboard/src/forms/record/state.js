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

const hasScore = (value) => value !== '' && value !== undefined && value !== null;

// Games won by each side of a best-of match (`games`: 'a' | 'b' | 'draw' per game), and
// whether someone has reached the wins needed.
export const matchScore = (games = [], bestOf = 1) => {
    const needed = Math.ceil(bestOf / 2);
    const wins = [
        games.filter((game) => game === 'a').length,
        games.filter((game) => game === 'b').length,
    ];
    return { wins, finished: wins[0] >= needed || wins[1] >= needed };
};

// A best-of match is complete once someone has won it, or it was ended early (time).
export const matchComplete = (state, bestOf) =>
    (state.games || []).length > 0 &&
    (matchScore(state.games, bestOf).finished || Boolean(state.matchEnded));

// Units that get a place: players, or team numbers in team games.
const unitsOf = (state) =>
    state.shape === 'teams'
        ? [...new Set(state.players.map((player) => state.teams[player.id] || 1))].sort(
              (a, b) => a - b
          )
        : state.players.map((player) => player.id);

// A unit's score: the player's points, or the sum of a team's points. Null until every
// player in it has points.
export const unitScore = (state, unit) => {
    const members =
        state.shape === 'teams'
            ? state.players.filter((player) => (state.teams[player.id] || 1) === unit)
            : state.players.filter((player) => player.id === unit);
    if (!members.length || members.some((player) => !hasScore(state.scores[player.id]))) {
        return null;
    }
    return members.reduce((sum, player) => sum + Number(state.scores[player.id]), 0);
};

// Score-decided formats (TI4, Dune, Catan): places follow the points. With `ties: 'shared'`
// equal points share a place; with 'tiebreak' each group of equal points is ordered by
// `state.tiebreak[score]` (units tapped in order). Returns the state with `placements`
// filled in and `ties`: every group of equal points that needs a tiebreak, with the order
// tapped so far (complete once `order` holds every unit).
export const withScoredPlaces = (state, format) => {
    const units = unitsOf(state);
    const scores = new Map(units.map((unit) => [unit, unitScore(state, unit)]));
    const placements = {};
    const ties = [];

    if ([...scores.values()].some((score) => score === null)) {
        return { ...state, placements, ties };
    }

    const values = [...scores.values()];
    for (const unit of units) {
        const score = scores.get(unit);
        const shared = 1 + values.filter((other) => other > score).length;
        const group = units.filter((other) => scores.get(other) === score);

        if (group.length === 1 || format.scored.ties !== 'tiebreak') {
            placements[unit] = shared;
            continue;
        }

        const order = (state.tiebreak?.[score] || []).filter((entry) => group.includes(entry));
        if (order.length === group.length) {
            placements[unit] = shared + order.indexOf(unit);
        }
        if (!ties.some((tie) => tie.score === score)) {
            ties.push({ score, units: group, order });
        }
    }

    return { ...state, placements, ties };
};

// Rebuilds the tiebreak order of a saved game from its placements.
const tiebreakOf = (game) => {
    const units = new Map();
    for (const entry of game.participants) {
        const key = game.shape === 'teams' ? entry.team || 1 : entry.playerId;
        const current = units.get(key) || { key, score: 0, placement: entry.placement };
        current.score += Number(entry.score) || 0;
        units.set(key, current);
    }
    const tiebreak = {};
    for (const unit of [...units.values()].sort((a, b) => a.placement - b.placement)) {
        tiebreak[unit.score] = [...(tiebreak[unit.score] || []), unit.key];
    }
    return tiebreak;
};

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
            tiebreak: game.status === 'completed' ? tiebreakOf(game) : {},
            outcome: game.shape === 'coop' ? participants[0]?.result : undefined,
            placeMode:
                game.status === 'completed'
                    ? 'select'
                    : startMode(leaderboard, inTournament || game.tournamentId),
            draw: game.shape === '1v1' && participants[0]?.result === 'draw',
            // Best-of match: the winner of each game, with 'a' as the first player shown.
            games: matchGamesFor(game),
            matchEnded: Boolean(game.meta?.ended),
            meta: withoutMatch(game.meta),
            notes: game.notes || '',
            playedAt: toLocalInput(game.playedAt),
            round: game.round,
            tableNumber: game.tableNumber,
        };
    }

    return {
        leaderboardId: leaderboard?.id,
        shape: leaderboard?.shapes?.includes(leaderboard.defaultShape)
            ? leaderboard.defaultShape
            : leaderboard?.shapes?.[0] || leaderboard?.defaultShape || '1v1',
        players: [],
        placements: {},
        teams: {},
        scores: {},
        participantMeta: {},
        prefilled: {},
        tiebreak: {},
        outcome: undefined,
        draw: false,
        games: [],
        matchEnded: false,
        meta: {},
        notes: '',
        playedAt: toLocalInput(new Date()),
        placeMode: startMode(leaderboard, inTournament),
    };
};

// Game details without the match record, which the result step edits.
const withoutMatch = (meta = {}) =>
    Object.fromEntries(
        Object.entries(meta).filter(([key]) => !['games', 'sides', 'bestOf', 'ended'].includes(key))
    );

// The saved games of a match, as seen from the participants' order on screen.
const matchGamesFor = (game) => {
    const games = game.meta?.games;
    if (!Array.isArray(games)) {
        return [];
    }
    const flipped = game.meta.sides && game.meta.sides[0] !== game.participants[0]?.playerId;
    return flipped
        ? games.map((entry) => (entry === 'a' ? 'b' : entry === 'b' ? 'a' : entry))
        : games;
};

// Rematch: same players, shape and details, fresh result.
export const rematchState = (start, rematch) => ({
    ...start,
    shape: rematch.shape,
    players: rematch.participants.map((entry) => entry.player),
    participantMeta: byPlayer(rematch.participants, (entry) =>
        Object.fromEntries(
            Object.entries(entry.meta || {}).filter(([key]) => key !== 'savedDeckId')
        )
    ),
    prefilled: byPlayer(
        rematch.participants,
        () => true,
        (entry) => Object.keys(entry.meta || {}).length
    ),
    teams: byPlayer(rematch.participants, (entry) => entry.team || 1),
    meta: rematch.meta?.title ? { title: rematch.meta.title } : {},
});

// A result from the life counter: players, places (or a best-of match's games) and the
// decks picked at the table. Decks the table left empty keep what the sheet already has.
export const withLifeResult = (start, prefill) => ({
    ...start,
    players: prefill.players,
    participantMeta: { ...start.participantMeta, ...prefill.participantMeta },
    prefilled: { ...start.prefilled, ...prefill.prefilled },
    ...(prefill.games
        ? { games: prefill.games, matchEnded: Boolean(prefill.matchEnded), placements: {} }
        : {
              placements: prefill.placements,
              draw: start.shape === '1v1' && Boolean(prefill.draw),
              placeMode: prefill.placeMode,
          }),
});

// Players allowed in a lineup: 1v1 is two; formats can narrow it (TI4 3-8, Uprising 3v3).
export const lineupLimit = (shape, format) => {
    const limits = format?.players?.[shape];
    if (shape === '1v1') {
        return { min: 2, max: 2 };
    }
    return { min: limits?.min ?? (shape === 'coop' ? 1 : 2), max: limits?.max ?? null };
};

// Why the chosen players can't play this game yet, or null when they can.
export const lineupProblem = (state, t, format) => {
    const { min, max } = lineupLimit(state.shape, format);
    const count = state.players.length;
    if (count < min) {
        return count
            ? t('quick.statusMorePlayers', { n: min - count })
            : t('quick.statusPickPlayers');
    }
    if (max && count > max) {
        return t('quick.statusTooMany', { n: max });
    }
    if (state.shape === 'teams' && format?.teams) {
        const sizes = unitsOf(state).map(
            (team) =>
                state.players.filter((player) => (state.teams[player.id] || 1) === team).length
        );
        if (
            sizes.length !== format.teams.count ||
            sizes.some((size) => size !== format.teams.size)
        ) {
            return t('quick.statusTeamSizes', {
                count: format.teams.count,
                size: format.teams.size,
            });
        }
    }
    return null;
};

// What is still missing before the result can be saved, or null when it is complete.
// For score-decided formats pass the state from withScoredPlaces and the format.
export const missingStep = (state, t, format, { bestOf = 1 } = {}) => {
    const { players, shape, placements } = state;
    const limits = format?.players?.[shape];
    const needed = limits?.min ?? (shape === 'coop' ? 1 : 2);
    if (players.length === 0) {
        return t('quick.statusPickPlayers');
    }
    if (players.length < needed) {
        return t('quick.statusMorePlayers', { n: needed - players.length });
    }
    if (limits?.max && players.length > limits.max) {
        return t('quick.statusTooMany', { n: limits.max });
    }
    if (format?.scored) {
        if (shape === 'teams' && format.teams) {
            const sizes = unitsOf(state).map(
                (team) => players.filter((player) => (state.teams[player.id] || 1) === team).length
            );
            if (
                sizes.length !== format.teams.count ||
                sizes.some((size) => size !== format.teams.size)
            ) {
                return t('quick.statusTeamSizes', {
                    count: format.teams.count,
                    size: format.teams.size,
                });
            }
        }
        const unscored = players.filter((player) => !hasScore(state.scores[player.id])).length;
        if (unscored) {
            return t('quick.statusScores', { n: unscored });
        }
        return state.ties?.some((tie) => tie.order.length < tie.units.length)
            ? t('quick.statusTiebreak')
            : null;
    }
    if (shape === 'coop') {
        return state.outcome ? null : t('quick.statusCoop');
    }
    if (shape === '1v1' && bestOf > 1) {
        return matchComplete(state, bestOf)
            ? null
            : t('quick.statusGame', { n: (state.games || []).length + 1 });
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
export const resultSummary = (state, t, { bestOf = 1 } = {}) => {
    const { players, shape, placements, teams } = state;
    if (shape === '1v1' && bestOf > 1 && players.length === 2) {
        const { wins } = matchScore(state.games, bestOf);
        if (wins[0] === wins[1]) {
            return t('match.summaryDraw', { a: wins[0], b: wins[1] });
        }
        const winner = players[wins[0] > wins[1] ? 0 : 1];
        return t('match.summary', {
            winner: winner.firstName || winner.displayName,
            score: `${Math.max(...wins)}–${Math.min(...wins)}`,
        });
    }
    const winner = players.find((player) =>
        shape === 'teams' ? placements[teams[player.id] || 1] === 1 : placements[player.id] === 1
    );
    const isDraw =
        state.draw ||
        (shape !== 'coop' &&
            players.length > 1 &&
            Object.values(placements).filter((place) => place === 1).length > 1);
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

export const buildBody = (state, status, { tournament, nextTable, game, bestOf = 1 } = {}) => {
    const completed = status === 'completed';
    // Best-of matches send the game list; the server works out the score and result.
    const match = state.shape === '1v1' && bestOf > 1 && completed;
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
            score: match || score === '' || score === undefined ? null : Number(score),
            meta: state.participantMeta[player.id] || {},
            ...(state.shape === '1v1' && completed && !match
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
        meta: match
            ? {
                  ...state.meta,
                  games: state.games,
                  ...(matchScore(state.games, bestOf).finished ? {} : { ended: true }),
              }
            : state.meta,
        participants: match
            ? participants.map((entry) => ({ ...entry, placement: null, result: null }))
            : participants,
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

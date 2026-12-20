// Only earlier completed tables in this event may supply a new table's colours. Each player
// gets the colours from their latest earlier table that has any: an empty selection isn't
// stored, so a table without colours doesn't clear them for the rounds after it.
export const tournamentColors = (game, rounds = []) => {
    const result = {};
    if (game.status === 'completed') return result;
    const previous = rounds
        .flatMap((round) => round.games)
        .filter(
            (entry) =>
                entry.status === 'completed' &&
                entry.shape === '1v1' &&
                entry.round < game.round &&
                entry.tournamentId === game.tournamentId
        )
        .sort((a, b) => b.round - a.round || b.id - a.id);
    for (const participant of game.participants) {
        if (participant.meta?.colors?.length) continue;
        const last = previous
            .flatMap((entry) => entry.participants)
            .find((entry) => entry.playerId === participant.playerId && entry.meta?.colors?.length);
        if (last) result[participant.playerId] = [...last.meta.colors];
    }
    return result;
};

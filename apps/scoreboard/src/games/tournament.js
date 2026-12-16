export const plannedRounds = (structure) => structure.rounds || structure.recommended.rounds;

export const plannedCut = (structure) => structure.cut ?? structure.recommended.cut;

// "Round 2 of 3", "Top 8", "Final" for structured events; "Round 2" otherwise.
export const roundTitle = (round, data, t) => {
    if (!round) return t('tournament.rounds');
    const structure = data.structure;
    if (round.phase === 'cut') {
        const size = round.games.reduce((sum, game) => sum + game.participants.length, 0);
        return round.games.length === 1
            ? t('structure.final')
            : t('structure.playoff', { n: size });
    }
    if (!structure || structure.structure === 'manual') {
        return t('tournament.round', { n: round.round });
    }
    return t('structure.swissRound', { n: round.round, total: plannedRounds(structure) });
};

// What the "next" button does for automatically paired events.
export const nextStep = (data) => {
    const { tournament, structure, rounds } = data;
    const active = data.entrants.filter((entry) => !entry.dropped).length;
    const cut = plannedCut(structure);
    const current = rounds.find((round) => round.round === tournament.currentRound);
    const open = current?.games.filter((game) => game.status !== 'completed').length || 0;
    const swissPlayed = rounds.filter((round) => round.phase !== 'cut').length;

    if (open > 0) return { kind: 'wait', open };
    if (structure.phase === 'cut') {
        const tables = current?.games.length || 0;
        return tables <= 1 ? { kind: 'done' } : { kind: 'cut-next' };
    }
    if (swissPlayed < plannedRounds(structure)) {
        return { kind: 'pair', round: tournament.currentRound + 1 };
    }
    if (cut > 0 && active >= cut) return { kind: 'cut', size: cut };
    return { kind: 'done' };
};

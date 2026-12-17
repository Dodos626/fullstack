export const plannedRounds = (structure) => structure.rounds || structure.recommended.rounds;

export const plannedCut = (structure) => structure.cut ?? structure.recommended.cut;

export const isElimination = (structure) =>
    structure?.structure === 'elimination' || structure?.structure === 'double';

// Single elimination rounds by how many players are left: Final, Semifinals,
// Quarterfinals, then "Round of 16"; `fromEnd` 0 is the final.
const eliminationRoundName = (fromEnd, t) =>
    fromEnd === 0
        ? t('structure.final')
        : fromEnd === 1
          ? t('elim.semifinals')
          : fromEnd === 2
            ? t('elim.quarterfinals')
            : t('elim.roundOf', { n: 2 ** (fromEnd + 1) });

// A bracket match's name: "Quarterfinals", "Winners round 2", "Losers round 3",
// "Grand final", "3rd place match".
export const matchName = (match, bracket, t) => {
    if (match.kind === 'GF') {
        return match.id === 'GF2' ? t('elim.grandFinalReset') : t('elim.grandFinal');
    }
    if (match.kind === '3P') return t('elim.thirdPlace');
    if (match.kind === 'L') {
        return match.round === bracket.losersRounds
            ? t('elim.losersFinal')
            : t('elim.losersRound', { n: match.round });
    }
    if (bracket.type === 'double') {
        return match.round === bracket.rounds
            ? t('elim.winnersFinal')
            : t('elim.winnersRound', { n: match.round });
    }
    return eliminationRoundName(bracket.rounds - match.round, t);
};

// Short table label for mixed rounds: W-R1, L-R2, GF.
export const matchTag = (match, bracket, t) =>
    match.kind === 'GF'
        ? t('elim.tagFinal')
        : match.kind === '3P'
          ? t('elim.tagThird')
          : bracket.type === 'double'
            ? `${match.kind}-R${match.round}`
            : null;

// Bracket match of each table in a round, by game id.
export const roundMatches = (round, data) => {
    if (!round?.matches || !data.bracket?.sections) return new Map();
    const all = data.bracket.sections.flatMap((section) =>
        section.rounds.flatMap((entry) => entry.tables)
    );
    return new Map(
        round.games.map((game, index) => [
            game.id,
            all.find((match) => match.id === round.matches[index]) || null,
        ])
    );
};

// "Round 2 of 3", "Top 8", "Final" for structured events; "Round 2" otherwise.
export const roundTitle = (round, data, t) => {
    if (!round) return t('tournament.rounds');
    const structure = data.structure;
    if (round.phase === 'elim' && data.bracket?.sections) {
        const matches = [...roundMatches(round, data).values()].filter(Boolean);
        const names = [...new Set(matches.map((match) => matchName(match, data.bracket, t)))];
        // One stage: its name. A mixed double-elimination round: "Round 4 · Winners final,
        // Losers round 3".
        return names.length === 1
            ? names[0]
            : `${t('tournament.round', { n: round.round })} · ${names.join(', ')}`;
    }
    if (round.phase === 'cut') {
        const size = round.games.reduce((sum, game) => sum + game.participants.length, 0);
        // Top 10 pods: seeds 1 and 2 wait in the final, so count them in the round.
        const waiting = round.byes?.length || 0;
        return round.games.length === 1 && !waiting
            ? t('structure.final')
            : t('structure.playoff', { n: size + waiting });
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
    const swissPlayed = Object.values(structure.pairings || {}).filter(
        (pairing) => pairing.phase !== 'cut' && pairing.phase !== 'elim'
    ).length;

    if (open > 0) return { kind: 'wait', open };
    if (isElimination(structure)) {
        return data.bracket?.complete
            ? { kind: 'done' }
            : { kind: 'pair', round: tournament.currentRound + 1 };
    }
    if (active < 2 && swissPlayed >= plannedRounds(structure)) {
        return { kind: 'done' };
    }
    if (structure.phase === 'cut') {
        const tables = current?.games.length || 0;
        return tables <= 1 ? { kind: 'done' } : { kind: 'cut-next' };
    }
    if (swissPlayed < plannedRounds(structure)) {
        const nextRound = tournament.currentRound + 1;
        if (structure.structure === 'roundrobin' && structure.schedule?.[nextRound - 1]) {
            const remainingRounds = structure.schedule
                .slice(nextRound - 1)
                .some(
                    (round) =>
                        round.tables.some((table) =>
                            table.every(
                                (id) => !data.entrants.find((entry) => entry.id === id)?.dropped
                            )
                        ) ||
                        round.rest.some(
                            (id) => !data.entrants.find((entry) => entry.id === id)?.dropped
                        )
                );
            if (!remainingRounds) return { kind: 'done' };
        }
        return { kind: 'pair', round: nextRound };
    }
    const activeCut = Math.min(cut, active);
    if (activeCut >= 2) return { kind: 'cut', size: activeCut };
    return { kind: 'done' };
};

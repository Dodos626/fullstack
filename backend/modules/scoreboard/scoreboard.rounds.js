// Pure helpers over a tournament's `meta.pairings` ({ [round]: { phase, tables, byes,
// losses… } }), shared by the tournament and game services.

// Phases whose `byes` are not points: top cut seeds waiting for a later round, and
// elimination brackets (walkovers are resolved by the bracket itself).
const UNSCORED_PHASES = ['cut', 'elim'];

// { [round]: [playerId] } for a list kept on each scored round's pairing: `byes`, or
// `losses` (rounds a late player missed, counted as losses by the organiser).
const perRound = (pairings, key) =>
    Object.fromEntries(
        Object.entries(pairings || {})
            .filter(([, round]) => !UNSCORED_PHASES.includes(round.phase) && round[key]?.length)
            .map(([round, entry]) => [round, entry[key]])
    );

// Whether `game` ({ round, participants: [{ playerId }] }) is one of the tables its
// round was paired with.
const isPairedTable = (pairings, game) => {
    const ids = (game.participants || []).map((participant) => participant.playerId);
    return Boolean(
        ids.length &&
        pairings?.[game.round]?.tables?.some(
            (table) => table.length === ids.length && table.every((id) => ids.includes(id))
        )
    );
};

// A player seated at a table can't also sit the round out: drops them from that round's
// byes and missed-round losses. Returns the new pairings, or null when nothing changes.
const withoutSeated = (pairings, round, playerIds) => {
    const entry = pairings?.[round];
    if (!entry || UNSCORED_PHASES.includes(entry.phase)) return null;
    const seated = new Set(playerIds);
    const lists = ['byes', 'losses'].filter((key) => entry[key]?.some((id) => seated.has(id)));
    if (!lists.length) return null;
    const next = { ...entry };
    for (const key of lists) next[key] = entry[key].filter((id) => !seated.has(id));
    return { ...pairings, [round]: next };
};

// A late entry's `meta.late` ({ from, missed }) once `round` is unpaired: they can now play
// it, so they joined from that round at the latest. Null when no missed round is left.
const lateAfterUnpair = (late, round) => {
    if (!late || late.from <= round) return late || null;
    return round <= 1 ? null : { ...late, from: round };
};

module.exports = { perRound, isPairedTable, withoutSeated, lateAfterUnpair };

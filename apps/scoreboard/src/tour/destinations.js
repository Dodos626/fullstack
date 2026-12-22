// Where a guide shows, for guides whose page depends on the viewer: their own decks, the
// Stats tab of the first active leaderboard, the next tournament open for sign-up, a live
// tournament or the latest finished one. Returns { to, note } where `note` is a message
// key shown when there's nowhere to go yet. Shared by What's new and Account → Guides.
export const guideDestination = (
    target,
    { me, leaderboards = [], upcoming = [], tournaments = [], lastFinishedId = null }
) => {
    if (target === 'last-finished') {
        return lastFinishedId
            ? { to: `/tournaments/${lastFinishedId}` }
            : { note: 'auth.guides.finalResultsNext' };
    }
    if (target === 'live-tournament') {
        const event = tournaments.find((entry) => entry.status === 'live');
        return event ? { to: `/tournaments/${event.id}` } : { note: 'auth.guides.tournamentNext' };
    }
    if (target === 'open-signup') {
        const event = upcoming.find((entry) => entry.signup?.open);
        return event ? { to: `/tournaments/${event.id}` } : { note: 'auth.guides.signupNext' };
    }
    if (target === 'my-decks') {
        return me?.player
            ? { to: `/players/${me.player.username}?tab=decks` }
            : { note: 'auth.guides.decksNext' };
    }
    // The first active leaderboard with Play game (Magic or Flesh and Blood).
    if (target === 'life-counter') {
        const board = leaderboards.find(
            (entry) =>
                entry.active &&
                ['mtg', 'fab'].includes(entry.gameType) &&
                entry.format !== 'two-headed-giant' &&
                ['1v1', 'ffa'].includes(entry.shapes?.[0] ?? entry.defaultShape)
        );
        return board ? { to: `/${board.slug}` } : { note: 'auth.guides.lifeCounterNext' };
    }
    if (target === 'leaderboard-stats') {
        const board = leaderboards.find((entry) => entry.active);
        return board ? { to: `/${board.slug}?tab=stats` } : { note: 'auth.guides.statsNext' };
    }
    return { to: target };
};

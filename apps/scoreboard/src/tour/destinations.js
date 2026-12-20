// Where a guide shows, for guides whose page depends on the viewer: their own decks, or the
// Stats tab of the first active leaderboard. Returns { to, note } where `note` is a message
// key shown when there's nowhere to go yet. Shared by What's new and Account → Guides.
export const guideDestination = (target, { me, leaderboards = [] }) => {
    if (target === 'my-decks') {
        return me?.player
            ? { to: `/players/${me.player.username}?tab=decks` }
            : { note: 'auth.guides.decksNext' };
    }
    if (target === 'leaderboard-stats') {
        const board = leaderboards.find((entry) => entry.active);
        return board ? { to: `/${board.slug}?tab=stats` } : { note: 'auth.guides.statsNext' };
    }
    return { to: target };
};

// Versions and "What's new". Every update gets the next version number (ask which one:
// see AGENTS.md at the repository root) and an entry at the end of this list with its
// date and items; each item's texts go under `whatsNew.items.<id>` in i18n/messages.js
// (en and el). Keep package.json's "version" the same as the latest entry.
//
// Returning users see one pop-up with every version newer than the one they last saw;
// new users start at the latest version. Account → Versions lists every version.
//
// item: { id, icon, audience?: 'all' | 'member' | 'admin', guide?: tour id from steps.js,
//         to?: path to open for "Show me", phone?: only on phones }
// "Show me" replays the guide (and opens `to` first); items without a guide just inform.
export const RELEASES = [
    {
        version: '0.0.1',
        date: '2026-12-17',
        items: [
            { id: 'newGames', icon: 'trophy' },
            { id: 'simplerMagic', icon: 'cards' },
            { id: 'recordHere', icon: 'plus', audience: 'member' },
            { id: 'gameRules', icon: 'swords', audience: 'member' },
            { id: 'hotStreak', icon: 'flame' },
            { id: 'install', icon: 'upload', guide: 'install', to: '/', phone: true },
        ],
    },
    {
        version: '0.0.2',
        date: '2026-12-17',
        items: [
            { id: 'recordSteps', icon: 'listOrdered', audience: 'member' },
            { id: 'bestOf', icon: 'cards' },
            { id: 'lastDeck', icon: 'repeat', audience: 'member' },
            { id: 'fabSingle', icon: 'swords' },
        ],
    },
    {
        version: '0.0.3',
        date: '2026-12-17',
        items: [
            { id: 'mtgTournaments', icon: 'swords', audience: 'member' },
            { id: 'draftPods', icon: 'cards' },
            { id: 'commanderPods', icon: 'users' },
            { id: 'fairerPairings', icon: 'trophy' },
            { id: 'tournamentSteps', icon: 'listOrdered', audience: 'member' },
        ],
    },
    {
        version: '0.0.5',
        date: '2026-12-17',
        items: [
            { id: 'bracketChart', icon: 'swords' },
            { id: 'statsTabs', icon: 'chart' },
            { id: 'roundRobin', icon: 'repeat', audience: 'member' },
            { id: 'elimination', icon: 'trophy', audience: 'member' },
            { id: 'reportResults', icon: 'check' },
            { id: 'yourTable', icon: 'pin' },
            { id: 'tvUpgrades', icon: 'tv' },
            { id: 'newBadges', icon: 'award' },
            { id: 'challenges', icon: 'target' },
            { id: 'yearReview', icon: 'calendar' },
        ],
    },
    {
        version: '0.0.6',
        date: '2026-12-20',
        items: [
            { id: 'tournamentDetails', icon: 'cards' },
            { id: 'casualLeaderboards', icon: 'trophy' },
            { id: 'casualStats', icon: 'chart' },
            { id: 'liveHome', icon: 'swords' },
            { id: 'passwordRecovery', icon: 'user' },
        ],
    },
    {
        version: '0.0.7',
        date: '2026-12-20',
        items: [
            { id: 'roundColors', icon: 'cards' },
            { id: 'standingsCrash', icon: 'trophy' },
            { id: 'allTournamentTables', icon: 'swords' },
            { id: 'hideEmptyLive', icon: 'swords', guide: 'home', to: '/' },
            { id: 'savedPlayerDecks', icon: 'cards', guide: 'decks', to: 'my-decks' },
            { id: 'personalLiveCards', icon: 'users', guide: 'home', to: '/' },
            { id: 'clearerStats', icon: 'chart', guide: 'stats', to: 'leaderboard-stats' },
            { id: 'deckHistoryFixes', icon: 'cards', guide: 'decks', to: 'my-decks' },
        ],
    },
    {
        version: '0.0.8',
        date: '2026-12-20',
        items: [
            { id: 'selfSignup', icon: 'userPlus', guide: 'signup', to: 'open-signup' },
            { id: 'upcomingHome', icon: 'calendar', guide: 'home', to: '/' },
        ],
    },
    {
        version: '0.0.9',
        date: '2026-12-20',
        items: [
            { id: 'tournamentNotifications', icon: 'bell', guide: 'account', to: '/account' },
            {
                id: 'remindTables',
                icon: 'bell',
                audience: 'member',
                guide: 'tournament',
                to: 'live-tournament',
            },
            {
                id: 'latePlayers',
                icon: 'userPlus',
                audience: 'member',
                guide: 'tournament',
                to: 'live-tournament',
            },
            { id: 'prizes', icon: 'award', guide: 'finalResults', to: 'last-finished' },
        ],
    },
    {
        version: '0.0.10',
        date: '2026-12-20',
        items: [
            { id: 'deckPages', icon: 'cards', guide: 'decks', to: 'my-decks' },
            { id: 'moreDecks', icon: 'layers', guide: 'decks', to: 'my-decks' },
            { id: 'attendanceBadges', icon: 'award' },
            { id: 'playerOfMonth', icon: 'crown', guide: 'home', to: '/' },
        ],
    },
    {
        version: '0.0.11',
        date: '2026-12-20',
        items: [
            { id: 'fixesTournaments', icon: 'trophy' },
            { id: 'fasterOffline', icon: 'zap' },
            { id: 'clubTime', icon: 'calendar' },
            { id: 'smoother', icon: 'check' },
        ],
    },
    {
        version: '0.2.0',
        date: '2026-12-22',
        items: [
            {
                id: 'lifeCounter',
                icon: 'heart',
                audience: 'member',
                guide: 'lifeCounter',
                to: 'life-counter',
            },
        ],
    },
];

export const LATEST_VERSION = RELEASES[RELEASES.length - 1].version;

// Compares "0.0.1"-style versions. Anything that isn't one (older builds stored a release
// number) counts as older than every version.
export const compareVersions = (a, b) => {
    const parts = (value) =>
        typeof value === 'string' && /^\d+(\.\d+)*$/.test(value)
            ? value.split('.').map(Number)
            : null;
    const left = parts(a);
    const right = parts(b);
    if (!left || !right) {
        return left ? 1 : right ? -1 : 0;
    }
    for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
        const diff = (left[index] || 0) - (right[index] || 0);
        if (diff) {
            return Math.sign(diff);
        }
    }
    return 0;
};

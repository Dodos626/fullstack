// Every tip in the app. Steps point at the first visible element marked
// data-tour="<target>" (the sidebar on desktop and the tab bar on phones carry the same
// markers); a step whose target isn't on screen is skipped, one without a target is centred.
//
// kind:
// - start: the first-run tour, shown on the main tabs.
// - hint: shown anywhere, the first time its `requires` element is on screen.
// - news: "what's new" for returning users; someone taking the start tour never sees the
//   news that existed before it. Add one per feature with a new id.
// audience: visitor (can't edit), member (can edit; admins too), admin, all.
// version: bump it to show a changed tip again to everyone who has seen it.
export const TOURS = {
    visitor: {
        kind: 'start',
        audience: 'visitor',
        steps: [
            { id: 'club', target: ['leaderboardCard', 'club'] },
            { id: 'players', target: ['players'] },
            { id: 'account', target: ['account'] },
        ],
    },
    member: {
        kind: 'start',
        audience: 'member',
        finalAction: 'record',
        steps: [
            { id: 'record', target: ['record'] },
            { id: 'add', target: ['add', 'manage'] },
            { id: 'own' },
        ],
    },
    admin: {
        kind: 'start',
        audience: 'admin',
        steps: [
            { id: 'manage', target: ['manage'] },
            { id: 'newLeaderboard', target: ['newLeaderboard'] },
        ],
    },
    afterSave: {
        kind: 'hint',
        audience: 'member',
        requires: 'undo',
        // The toast it points at goes away on its own.
        closeWhenGone: true,
        // May follow another tip on the same page (it appears after an action).
        followUp: true,
        steps: [{ id: 'undo', target: ['undo'] }],
    },
    tonight: {
        kind: 'hint',
        audience: 'member',
        requires: 'tonight',
        steps: [{ id: 'tonight', target: ['tonight'] }],
    },
    tournament: {
        kind: 'hint',
        audience: 'member',
        // Only once the tournament is running, so every step has something to point at.
        requires: 'tournamentTimer',
        steps: [
            { id: 'action', target: ['tournamentAction'] },
            { id: 'tables', target: ['tournamentTable'] },
            { id: 'rounds', target: ['tournamentNext'] },
            { id: 'timer', target: ['tournamentTimer'] },
            { id: 'menu', target: ['pageMenu'] },
        ],
    },
    guides: {
        kind: 'news',
        audience: 'all',
        requires: 'account',
        steps: [{ id: 'guides', target: ['account'] }],
    },
};

export const START_TOURS = Object.keys(TOURS).filter((id) => TOURS[id].kind === 'start');
export const NEWS = Object.keys(TOURS).filter((id) => TOURS[id].kind === 'news');

export const versionOf = (id) => TOURS[id]?.version ?? 1;

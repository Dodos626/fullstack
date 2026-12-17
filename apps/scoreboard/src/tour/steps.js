// Every tip in the app. Steps point at the first visible element marked
// data-tour="<target>" (the sidebar on desktop and the tab bar on phones carry the same
// markers); a step whose target isn't on screen is skipped, one without a target is centred.
//
// kind:
// - start: the first-run tour, shown on the main tabs.
// - hint: shown anywhere, the first time its `requires` element is on screen (or, without
//   `requires`, on the main tabs once the first-run tour is done).
// Any tip can be replayed from Account → Guides or "Show me" in What's new.
// Announcing a release (one "What's new" pop-up for returning users) is in releases.js.
// audience: visitor (can't edit), loggedIn, member (can edit; admins too), admin, all.
// when: extra condition from the launcher ('phoneBrowser': a phone not running the installed app).
// steps[].action: a button on the step ('install').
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
        // Games are recorded inside a leaderboard now; version 2 shows the new tour again.
        version: 2,
        steps: [
            { id: 'record', target: ['leaderboardCard', 'club'] },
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
    account: {
        kind: 'hint',
        // Visitors come to Account to log in; they can still open it from Guides.
        audience: 'loggedIn',
        requires: 'theme',
        steps: [
            { id: 'theme', target: ['theme'] },
            { id: 'background', target: ['background'] },
            { id: 'language', target: ['language'] },
            { id: 'password', target: ['password'] },
            { id: 'guides', target: ['guides'] },
        ],
    },
    leaderboard: {
        kind: 'hint',
        audience: 'all',
        requires: 'leaderboardTabs',
        steps: [
            { id: 'tabs', target: ['leaderboardTabs'] },
            { id: 'filters', target: ['filters'] },
            { id: 'menu', target: ['pageMenu'] },
        ],
    },
    profile: {
        kind: 'hint',
        audience: 'all',
        requires: 'profileTabs',
        steps: [
            { id: 'tabs', target: ['profileTabs'] },
            { id: 'actions', target: ['profileActions'] },
        ],
    },
    rivalry: {
        kind: 'hint',
        audience: 'all',
        requires: 'rivalryPicker',
        steps: [{ id: 'picker', target: ['rivalryPicker'] }],
    },
    rivalryResult: {
        kind: 'hint',
        audience: 'all',
        requires: 'rivalryTabs',
        steps: [
            { id: 'scope', target: ['rivalryScope'] },
            { id: 'tabs', target: ['rivalryTabs'] },
        ],
    },
    manage: {
        kind: 'hint',
        audience: 'admin',
        requires: 'manageTabs',
        steps: [{ id: 'tabs', target: ['manageTabs'] }, { id: 'logins' }, { id: 'audit' }],
    },
    install: {
        kind: 'hint',
        audience: 'all',
        when: 'phoneBrowser',
        steps: [{ id: 'install', action: 'install' }],
    },
};

export const START_TOURS = Object.keys(TOURS).filter((id) => TOURS[id].kind === 'start');

export const versionOf = (id) => TOURS[id]?.version ?? 1;

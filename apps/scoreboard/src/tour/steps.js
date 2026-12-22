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
        version: 2,
        kind: 'start',
        audience: 'visitor',
        steps: [
            { id: 'club', target: ['leaderboards', 'club'] },
            { id: 'players', target: ['players'] },
            { id: 'account', target: ['account'] },
        ],
    },
    member: {
        kind: 'start',
        audience: 'member',
        // Games are recorded inside a leaderboard now; version 2 shows the new tour again.
        version: 4,
        steps: [
            { id: 'record', target: ['leaderboards', 'club'] },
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
    tournament: {
        version: 5,
        kind: 'hint',
        audience: 'member',
        // Only once the tournament is running, so every step has something to point at.
        requires: 'tournamentTimer',
        steps: [
            { id: 'signup' },
            { id: 'action', target: ['tournamentAction'] },
            { id: 'tables', target: ['tournamentTable'] },
            // Only Magic 1v1 tables carry this marker.
            { id: 'colors', target: ['tournamentColors'] },
            { id: 'rounds', target: ['tournamentNext'] },
            { id: 'timer', target: ['tournamentTimer'] },
            // Only while some table of the current round has no result.
            { id: 'remind', target: ['tournamentRemind'] },
            { id: 'late' },
            { id: 'menu', target: ['pageMenu'] },
        ],
    },
    account: {
        version: 3,
        kind: 'hint',
        // Visitors come to Account to log in; they can still open it from Guides.
        audience: 'loggedIn',
        requires: 'theme',
        steps: [
            { id: 'decks', target: ['myDecks'] },
            { id: 'theme', target: ['theme'] },
            { id: 'background', target: ['background'] },
            { id: 'language', target: ['language'] },
            // Only where the phone or browser supports notifications.
            { id: 'notifications', target: ['notifications'] },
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
        version: 2,
        kind: 'hint',
        audience: 'all',
        requires: 'profileSections',
        steps: [
            { id: 'tabs', target: ['profileSections'] },
            { id: 'summary', target: ['profileSummary'] },
            { id: 'actions', target: ['profileActions'] },
        ],
    },
    rivalry: {
        kind: 'hint',
        audience: 'all',
        requires: 'rivalryPicker',
        steps: [{ id: 'picker', target: ['rivalryPicker'] }],
    },
    home: {
        version: 3,
        kind: 'hint',
        audience: 'all',
        requires: 'homeLeaderboards',
        steps: [
            { id: 'live', target: ['homeLive'] },
            { id: 'upcoming', target: ['homeUpcoming'] },
            { id: 'more', target: ['homeMoreLive'] },
            // Only once someone has two event nights in the month.
            { id: 'month', target: ['playerOfMonth'] },
            { id: 'leaderboards', target: ['homeLeaderboards'] },
        ],
    },
    // A finished tournament with results.
    finalResults: {
        kind: 'hint',
        audience: 'all',
        requires: 'finalResults',
        steps: [{ id: 'card', target: ['finalResults'] }],
    },
    // A draft tournament with sign-up open.
    signup: {
        kind: 'hint',
        audience: 'all',
        requires: 'signupPanel',
        steps: [
            { id: 'panel', target: ['signupPanel'] },
            { id: 'join', target: ['signupJoin'] },
        ],
    },
    decks: {
        version: 3,
        kind: 'hint',
        audience: 'all',
        requires: 'playerDecks',
        steps: [
            { id: 'collection', target: ['playerDecks'] },
            { id: 'add', target: ['addDeck'] },
            { id: 'page', target: ['deckLink'] },
            { id: 'selection' },
            { id: 'history' },
        ],
    },
    stats: {
        kind: 'hint',
        audience: 'all',
        requires: 'simpleStats',
        steps: [{ id: 'summary', target: ['simpleStats'] }, { id: 'more' }],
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
    // A Magic or Flesh and Blood leaderboard with Play game; the counter steps are text only,
    // and the table step shows only at a player's own tournament table.
    lifeCounter: {
        kind: 'hint',
        audience: 'member',
        requires: 'playGame',
        steps: [
            { id: 'play', target: ['playGame'] },
            { id: 'tap' },
            { id: 'conclude' },
            { id: 'table', target: ['tableLifeCounter'] },
        ],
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

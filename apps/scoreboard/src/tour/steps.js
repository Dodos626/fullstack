// Each step points at the first visible element marked data-tour="<target>". The
// sidebar (desktop) and tab bar (phones) carry the same markers. A step whose target
// isn't on screen is skipped; a step without a target shows in the middle.
export const TOURS = {
    visitor: [
        { id: 'club', target: ['club'] },
        { id: 'players', target: ['players'] },
        { id: 'account', target: ['account'] },
    ],
    member: [
        { id: 'record', target: ['record'] },
        { id: 'add', target: ['add', 'manage'] },
        { id: 'own' },
    ],
    admin: [
        { id: 'manage', target: ['manage'] },
        { id: 'newLeaderboard', target: ['newLeaderboard'] },
    ],
};

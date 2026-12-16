// Optional per-game presentation. Games without an entry use the defaults.
// Add an entry here when a new game needs its own icon, colours or value formatting.
// `icon` is a name from components/Icon.jsx.

export const MANA = {
    W: '#f8f3dc',
    U: '#4f8fd6',
    B: '#3b3236',
    R: '#d9503f',
    G: '#3f9a5c',
    C: '#b8aeb0',
};

export const AVATAR_COLORS = [
    '#3d6b55',
    '#9a3f3f',
    '#7a5a22',
    '#355a80',
    '#5e4c86',
    '#256660',
    '#86502e',
];

const presentation = {
    mtg: {
        icon: 'cards',
        accent: 'var(--danger-text)',
        renderValue: (key, value) =>
            key === 'colors' && Array.isArray(value) ? { pips: value } : null,
    },
    fab: {
        icon: 'swords',
        accent: 'var(--accent-text)',
    },
    boardgame: {
        icon: 'meeple',
        accent: 'var(--success-text)',
    },
};

const fallback = { icon: 'dice', accent: 'var(--accent-text)' };

export const getPresentation = (gameType) => presentation[gameType] || fallback;
export const manaColor = (code) => MANA[code] || MANA.C;

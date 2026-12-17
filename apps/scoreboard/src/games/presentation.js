// Optional per-game presentation. Games without an entry use the defaults.
// Add an entry here when a new game needs its own icon, colours or value formatting.
// `icon` is a name from components/Icon.jsx. `logo` is the wide game logo (files in
// public/logos) and `emblem` a square mark for small spots; both fall back to the icon.
// `logoByFormat` overrides the logo per format (Dune: Imperium vs Uprising).
// `plate` puts the logo on a dark backing for logos made for dark backgrounds.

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
        logo: '/logos/mtg.png',
        emblem: '/logos/mtg-emblem.png',
        // The wordmark is black and needs a light backing on dark themes.
        lightPlate: true,
        renderValue: (key, value) =>
            key === 'colors' && Array.isArray(value) ? { pips: value } : null,
    },
    fab: {
        icon: 'swords',
        accent: 'var(--accent-text)',
        logo: '/logos/fab.png',
    },
    ti4: {
        icon: 'compass',
        accent: '#e0a33c',
        logo: '/logos/ti4.jpg',
        plate: true,
    },
    dune: {
        icon: 'hourglass',
        accent: '#d49a52',
        logo: '/logos/dune-imperium.png',
        logoByFormat: { uprising: '/logos/dune-uprising.png' },
        plate: true,
    },
    catan: {
        icon: 'flame',
        accent: '#d9822b',
        logo: '/logos/catan.svg',
        emblem: '/logos/catan.svg',
        tintEmblem: true,
        lightPlate: true,
    },
    boardgame: {
        icon: 'meeple',
        accent: 'var(--success-text)',
    },
};

const fallback = { icon: 'dice', accent: 'var(--accent-text)' };

export const getPresentation = (gameType) => presentation[gameType] || fallback;
export const logoFor = (gameType, format) => {
    const entry = getPresentation(gameType);
    return entry.logoByFormat?.[format] || entry.logo || null;
};
export const manaColor = (code) => MANA[code] || MANA.C;
export const manaSymbol = (code) => `/mana/${MANA[code] ? code : 'C'}.svg`;

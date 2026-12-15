const label = (en, el = en) => ({ en, el });

const colorOptions = [
    { value: 'W', label: label('White', 'Λευκό') },
    { value: 'U', label: label('Blue', 'Μπλε') },
    { value: 'B', label: label('Black', 'Μαύρο') },
    { value: 'R', label: label('Red', 'Κόκκινο') },
    { value: 'G', label: label('Green', 'Πράσινο') },
    { value: 'C', label: label('Colorless', 'Άχρωμο') },
];

// Official Commander brackets (2025): a shared language for how strong a deck is.
const bracketOptions = [
    { value: '1', label: label('1 · Exhibition', '1 · Exhibition') },
    { value: '2', label: label('2 · Core', '2 · Core') },
    { value: '3', label: label('3 · Upgraded', '3 · Upgraded') },
    { value: '4', label: label('4 · Optimized', '4 · Optimized') },
    { value: '5', label: label('5 · cEDH', '5 · cEDH') },
];

const matchPoints = { win: 3, draw: 1, loss: 0, participation: 0 };
const constructed = ['modern', 'standard', 'pioneer', 'legacy', 'pauper'];
const limited = ['draft', 'sealed', 'cube'];

module.exports = {
    id: 'mtg',
    name: label('Magic: The Gathering'),
    shortName: 'MTG',
    formats: [
        {
            id: 'commander',
            name: label('Commander'),
            shapes: ['ffa', 'teams', '1v1'],
            defaultShape: 'ffa',
            points: { win: 3, draw: 1, loss: 0, participation: 1, placement: [3, 0, 0, 0] },
        },
        {
            id: 'draft',
            name: label('Draft'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            points: matchPoints,
        },
        {
            id: 'sealed',
            name: label('Sealed'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            points: matchPoints,
        },
        {
            id: 'cube',
            name: label('Cube'),
            shapes: ['1v1', 'ffa'],
            defaultShape: '1v1',
            points: matchPoints,
        },
        {
            id: 'modern',
            name: label('Modern'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            points: matchPoints,
        },
        {
            id: 'standard',
            name: label('Standard'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            points: matchPoints,
        },
        {
            id: 'pioneer',
            name: label('Pioneer'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            points: matchPoints,
        },
        {
            id: 'legacy',
            name: label('Legacy'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            points: matchPoints,
        },
        {
            id: 'pauper',
            name: label('Pauper'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            points: matchPoints,
        },
        {
            id: 'two-headed-giant',
            name: label('Two-Headed Giant'),
            shapes: ['teams'],
            defaultShape: 'teams',
            points: matchPoints,
        },
        {
            id: 'other',
            name: label('Other', 'Άλλο'),
            shapes: ['1v1', 'ffa', 'teams'],
            defaultShape: '1v1',
            points: matchPoints,
        },
    ],
    tournamentKinds: [
        { id: 'commander-night', name: label('Commander night', 'Βραδιά Commander') },
        { id: 'fnm', name: label('Friday Night Magic') },
        { id: 'draft', name: label('Draft') },
        { id: 'sealed', name: label('Sealed / Prerelease') },
        { id: 'constructed', name: label('Constructed event', 'Τουρνουά constructed') },
        { id: 'league', name: label('League', 'Πρωτάθλημα') },
    ],
    gameFields: [
        {
            key: 'turns',
            type: 'number',
            min: 1,
            max: 99,
            label: label('Turns', 'Γύροι παιχνιδιού'),
            formats: ['commander'],
        },
    ],
    participantFields: [
        {
            key: 'commander',
            type: 'card',
            lookup: 'mtg-commander',
            label: label('Commander'),
            formats: ['commander'],
            suggest: true,
            stats: true,
        },
        {
            key: 'partner',
            type: 'card',
            lookup: 'mtg-commander',
            label: label('Partner / background', 'Partner / background'),
            formats: ['commander'],
            optional: true,
            suggest: true,
        },
        {
            key: 'bracket',
            type: 'select',
            label: label('Bracket', 'Bracket'),
            options: bracketOptions,
            formats: ['commander'],
            stats: true,
        },
        {
            key: 'deck',
            type: 'text',
            label: label('Deck / archetype', 'Τράπουλα / archetype'),
            formats: [...constructed, ...limited, 'two-headed-giant', 'other'],
            suggest: true,
            stats: true,
        },
        {
            key: 'colors',
            type: 'multiselect',
            label: label('Colors', 'Χρώματα'),
            options: colorOptions,
            stats: true,
        },
    ],
};

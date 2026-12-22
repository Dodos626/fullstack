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
// 1v1 Swiss events; Commander leaderboards run pod events instead.
// Saved decks: constructed Magic decks are a name and colours.
const constructedDeck = { fields: ['deck', 'colors'], label: ['deck'] };
const nonCommander = ['duel', ...constructed, ...limited, 'two-headed-giant', 'other'];
// Life counter: starting life and how many seats a new game opens with.
const duelLife = { start: 20, seats: 2 };

module.exports = {
    id: 'mtg',
    name: label('Magic: The Gathering'),
    shortName: 'MTG',
    // New leaderboards choose 1v1 or Commander. `legacy` formats stay valid for existing
    // leaderboards but are not offered when creating one.
    formats: [
        {
            id: 'duel',
            name: label('1v1', '1v1'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            life: duelLife,
            points: matchPoints,
            // Matches are best of 3 unless the leaderboard or tournament says otherwise.
            bestOf: 3,
            deck: constructedDeck,
        },
        {
            id: 'commander',
            name: label('Commander'),
            shapes: ['ffa', 'teams', '1v1'],
            defaultShape: 'ffa',
            life: { start: 40, seats: 4 },
            points: { win: 3, draw: 1, loss: 0, participation: 1, placement: [3, 0, 0, 0] },
            // Pods are one game; a Commander event paired 1v1 can play longer matches.
            bestOf: 1,
            deck: { fields: ['commander', 'partner', 'colors'], label: ['commander', 'partner'] },
        },
        {
            id: 'draft',
            legacy: true,
            name: label('Draft'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            life: duelLife,
            points: matchPoints,
            bestOf: 3,
        },
        {
            id: 'sealed',
            legacy: true,
            name: label('Sealed'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            life: duelLife,
            points: matchPoints,
            bestOf: 3,
        },
        {
            id: 'cube',
            legacy: true,
            name: label('Cube'),
            shapes: ['1v1', 'ffa'],
            defaultShape: '1v1',
            life: duelLife,
            points: matchPoints,
            bestOf: 3,
        },
        {
            id: 'modern',
            legacy: true,
            name: label('Modern'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            life: duelLife,
            points: matchPoints,
            bestOf: 3,
            deck: constructedDeck,
        },
        {
            id: 'standard',
            legacy: true,
            name: label('Standard'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            life: duelLife,
            points: matchPoints,
            bestOf: 3,
            deck: constructedDeck,
        },
        {
            id: 'pioneer',
            legacy: true,
            name: label('Pioneer'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            life: duelLife,
            points: matchPoints,
            bestOf: 3,
            deck: constructedDeck,
        },
        {
            id: 'legacy',
            legacy: true,
            name: label('Legacy'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            life: duelLife,
            points: matchPoints,
            bestOf: 3,
            deck: constructedDeck,
        },
        {
            id: 'pauper',
            legacy: true,
            name: label('Pauper'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            life: duelLife,
            points: matchPoints,
            bestOf: 3,
            deck: constructedDeck,
        },
        {
            id: 'two-headed-giant',
            legacy: true,
            name: label('Two-Headed Giant'),
            shapes: ['teams'],
            defaultShape: 'teams',
            points: matchPoints,
            deck: constructedDeck,
        },
        {
            id: 'other',
            legacy: true,
            name: label('Other', 'Άλλο'),
            shapes: ['1v1', 'ffa', 'teams'],
            defaultShape: '1v1',
            life: duelLife,
            points: matchPoints,
            bestOf: 3,
            deck: constructedDeck,
        },
    ],
    // Three Magic tournament types, each with its own pairing rules:
    //   constructed - 1v1 Swiss (any format), MTR scoring and tiebreakers, top cut
    //   draft       - booster draft pods of up to 8 with draft seats; round 1 across the
    //                 table, then Swiss within each pod; optional top 8 draft playoff
    //   pods        - Commander free-for-all pods (TopDeck Multiplayer Addendum)
    // `structure` and `scoring` are the rules an event of this kind starts with; `formats`
    // limits a kind to leaderboards of those formats; `group` is how the form lists them.
    tournamentKinds: [
        {
            id: 'constructed',
            group: 'constructed',
            name: label('Constructed (Swiss 1v1)', 'Constructed (Swiss 1v1)'),
            structure: 'swiss',
            scoring: 'mtr',
            roundMinutes: 50,
            formats: nonCommander,
        },
        {
            id: 'fnm',
            group: 'constructed',
            name: label('Friday Night Magic'),
            structure: 'swiss',
            scoring: 'mtr',
            roundMinutes: 50,
            formats: nonCommander,
        },
        {
            id: 'draft',
            group: 'draft',
            name: label('Booster draft', 'Booster draft'),
            structure: 'draft',
            scoring: 'mtr',
            roundMinutes: 50,
            rounds: 3,
            cut: 0,
            formats: nonCommander,
        },
        {
            id: 'sealed',
            group: 'constructed',
            name: label('Sealed / Prerelease'),
            structure: 'swiss',
            scoring: 'mtr',
            roundMinutes: 50,
            formats: nonCommander,
        },
        {
            id: 'round-robin',
            group: 'bracket',
            name: label('Round robin', 'Round robin (όλοι με όλους)'),
            structure: 'roundrobin',
            scoring: 'mtr',
            roundMinutes: 50,
            cut: 0,
            formats: nonCommander,
        },
        {
            id: 'single-elim',
            group: 'bracket',
            name: label('Single elimination', 'Νοκ-άουτ'),
            structure: 'elimination',
            scoring: 'mtr',
            roundMinutes: 50,
            formats: nonCommander,
        },
        {
            id: 'double-elim',
            group: 'bracket',
            name: label('Double elimination', 'Διπλό νοκ-άουτ'),
            structure: 'double',
            scoring: 'mtr',
            roundMinutes: 50,
            formats: nonCommander,
        },
        {
            id: 'cedh',
            group: 'pods',
            name: label('Commander tournament (cEDH)', 'Τουρνουά Commander (cEDH)'),
            structure: 'pods',
            scoring: 'cedh',
            roundMinutes: 80,
            formats: ['commander'],
        },
        {
            id: 'commander-night',
            group: 'pods',
            name: label('Commander night (casual)', 'Βραδιά Commander (χαλαρή)'),
            structure: 'pods',
            scoring: 'placement',
            roundMinutes: 90,
            formats: ['commander'],
        },
        {
            id: 'league',
            name: label('League', 'Πρωτάθλημα'),
            structure: 'manual',
            scoring: 'mtr',
            formats: nonCommander,
        },
        {
            id: 'commander-league',
            name: label('League', 'Πρωτάθλημα'),
            structure: 'manual',
            scoring: 'placement',
            formats: ['commander'],
        },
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
            formats: ['duel', ...constructed, ...limited, 'two-headed-giant', 'other'],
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

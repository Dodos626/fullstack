const label = (en, el = en) => ({ en, el });

const leader = (name, expansion = 'base') => ({ value: name, label: label(name), expansion });

const imperiumLeaders = [
    leader('Paul Atreides'),
    leader('Duke Leto Atreides'),
    leader('Baron Vladimir Harkonnen'),
    leader('Glossu "The Beast" Rabban'),
    leader('Count Ilban Richese'),
    leader('Helena Richese'),
    leader('Earl Memnon Thorvald'),
    leader('Countess Ariana Thorvald'),
    leader('Archduke Armand Ecaz', 'ix'),
    leader('Ilesa Ecaz', 'ix'),
    leader('Prince Rhombur Vernius', 'ix'),
    leader('Tessia Vernius', 'ix'),
    leader('Viscount Hundro Moritani', 'ix'),
    leader('"Princess" Yuna Moritani', 'ix'),
];

const uprisingLeaders = [
    leader('Feyd-Rautha Harkonnen'),
    leader('Gurney Halleck'),
    leader('Lady Amber Metulli'),
    leader('Lady Jessica'),
    leader('Lady Margot Fenring'),
    leader("Muad'Dib"),
    leader('Princess Irulan'),
    leader('Reverend Mother Jessica'),
    leader('Shaddam Corrino IV'),
    leader('Staban Tuek'),
    leader('Chani', 'bloodlines'),
    leader('Count Hasimir Fenring', 'bloodlines'),
    leader('Duncan Idaho', 'bloodlines'),
    leader('Esmar Tuek', 'bloodlines'),
    leader('Gaius Helen Mohiam', 'bloodlines'),
    leader('Kota Odax of Ix', 'bloodlines'),
    leader('Liet Kynes', 'bloodlines'),
    leader('Piter De Vries', 'bloodlines'),
    leader("Steersman Y'rkoon", 'bloodlines'),
];

// Official tiebreakers: most spice, then solari, then water, then troops in the garrison.
const scored = {
    ties: 'tiebreak',
    tiebreak: label(
        'tap the tiebreak winner first (most spice, then solari, water, garrison troops)',
        'πάτα πρώτο τον νικητή της ισοβαθμίας (περισσότερο μπαχαρικό, μετά solari, νερό, στρατεύματα φρουράς)'
    ),
};
const placementPoints = { win: 3, draw: 1, loss: 0, participation: 0, placement: [3, 2, 1, 0] };

module.exports = {
    id: 'dune',
    name: label('Dune: Imperium'),
    shortName: 'Dune',
    formats: [
        {
            id: 'imperium',
            name: label('Original', 'Αρχικό'),
            shapes: ['ffa'],
            defaultShape: 'ffa',
            deck: { fields: ['leader'], label: ['leader'] },
            players: { ffa: { min: 2, max: 4 } },
            scored,
            points: placementPoints,
            tournament: { table: { ffa: { size: 4, min: 3 } }, rounds: 3, placement: [5, 3, 2, 1] },
        },
        {
            id: 'uprising',
            name: label('Uprising'),
            shapes: ['ffa', 'teams'],
            defaultShape: 'ffa',
            deck: { fields: ['leader'], label: ['leader'] },
            // Six players play as two teams of three (a Commander and two Allies);
            // a team's score is the sum of its players' victory points.
            players: { ffa: { min: 2, max: 4 }, teams: { min: 6, max: 6 } },
            teams: { count: 2, size: 3 },
            scored,
            points: placementPoints,
            // Team tournaments seat exactly six (3v3); the winning team scores the 1st-place points.
            tournament: {
                table: { ffa: { size: 4, min: 3 }, teams: { size: 6, fixed: true } },
                rounds: 3,
                placement: [5, 3, 2, 1],
            },
        },
    ],
    score: { label: label('Victory points', 'Πόντοι νίκης'), short: label('VP', 'ΠΝ') },
    tournamentKinds: [
        {
            id: 'tournament',
            name: label('Tournament', 'Τουρνουά'),
            structure: 'tables',
            scoring: 'vp',
            roundMinutes: 120,
        },
        {
            id: 'game-night',
            name: label('Game night', 'Βραδιά παιχνιδιού'),
            structure: 'manual',
            scoring: 'placement',
        },
        {
            id: 'league',
            name: label('League', 'Πρωτάθλημα'),
            structure: 'manual',
            scoring: 'placement',
        },
    ],
    gameFields: [
        {
            key: 'expansions',
            type: 'multiselect',
            label: label('Expansions', 'Επεκτάσεις'),
            options: [
                { value: 'ix', label: label('Rise of Ix') },
                { value: 'immortality', label: label('Immortality') },
            ],
            formats: ['imperium'],
        },
        {
            key: 'expansions',
            type: 'multiselect',
            label: label('Expansions', 'Επεκτάσεις'),
            options: [{ value: 'bloodlines', label: label('Bloodlines') }],
            formats: ['uprising'],
        },
    ],
    participantFields: [
        {
            key: 'leader',
            type: 'select',
            display: 'dropdown',
            filterBy: 'expansions',
            label: label('Leader', 'Ηγέτης'),
            options: imperiumLeaders,
            formats: ['imperium'],
            stats: true,
        },
        {
            key: 'leader',
            type: 'select',
            display: 'dropdown',
            filterBy: 'expansions',
            label: label('Leader', 'Ηγέτης'),
            options: uprisingLeaders,
            formats: ['uprising'],
            stats: true,
        },
        {
            key: 'role',
            type: 'select',
            label: label('Role', 'Ρόλος'),
            options: [
                { value: 'commander', label: label('Commander', 'Διοικητής') },
                { value: 'ally', label: label('Ally', 'Σύμμαχος') },
            ],
            formats: ['uprising'],
            shapes: ['teams'],
        },
    ],
};

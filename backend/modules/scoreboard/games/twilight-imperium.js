const label = (en, el = en) => ({ en, el });

const faction = (name, expansion = 'base') => ({ value: name, label: label(name), expansion });

const factions = [
    faction('The Arborec'),
    faction('The Barony of Letnev'),
    faction('The Clan of Saar'),
    faction('The Embers of Muaat'),
    faction('The Emirates of Hacan'),
    faction('The Federation of Sol'),
    faction('The Ghosts of Creuss'),
    faction('The L1Z1X Mindnet'),
    faction('The Mentak Coalition'),
    faction('The Naalu Collective'),
    faction('The Nekro Virus'),
    faction("Sardakk N'orr"),
    faction('The Universities of Jol-Nar'),
    faction('The Winnu'),
    faction('The Xxcha Kingdom'),
    faction('The Yin Brotherhood'),
    faction('The Yssaril Tribes'),
    faction('The Argent Flight', 'pok'),
    faction('The Empyrean', 'pok'),
    faction('The Mahact Gene-Sorcerers', 'pok'),
    faction('The Naaz-Rokha Alliance', 'pok'),
    faction('The Nomad', 'pok'),
    faction('The Titans of Ul', 'pok'),
    faction("The Vuil'Raith Cabal", 'pok'),
    faction('The Council Keleres', 'pok'),
    faction('Last Bastion', 'te'),
    faction('The Crimson Rebellion', 'te'),
    faction('The Deepwrought Scholarate', 'te'),
    faction('The Firmament / The Obsidian', 'te'),
    faction('The Ral Nel Consortium', 'te'),
];

module.exports = {
    id: 'ti4',
    name: label('Twilight Imperium'),
    shortName: 'TI4',
    formats: [
        {
            id: 'standard',
            name: label('4th Edition', '4η έκδοση'),
            shapes: ['ffa'],
            defaultShape: 'ffa',
            players: { ffa: { min: 3, max: 8 } },
            deck: { fields: ['faction'], label: ['faction'] },
            // Victory points decide the order. The game ends the moment someone reaches the
            // target, and simultaneous scorers are split by initiative order, so no ties.
            scored: {
                ties: 'tiebreak',
                tiebreak: label(
                    'tap the players in initiative order',
                    'πάτα τους παίκτες με σειρά πρωτοβουλίας'
                ),
            },
            points: { win: 3, draw: 1, loss: 0, participation: 0, placement: [3, 2, 1, 0] },
            // Tournaments: tables of up to 6 paired by points, ranked by placement points,
            // then total VP. One long game per round; a final table when there are enough players.
            tournament: {
                table: { ffa: { size: 6, min: 3 } },
                rounds: 1,
                placement: [5, 3, 2, 1, 0, 0],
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
            roundMinutes: 360,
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
            key: 'vpTarget',
            type: 'select',
            label: label('Game length', 'Διάρκεια παιχνιδιού'),
            options: [
                { value: '10', label: label('10 VP', '10 ΠΝ') },
                { value: '14', label: label('14 VP', '14 ΠΝ') },
            ],
            stats: true,
        },
        {
            key: 'expansions',
            type: 'multiselect',
            label: label('Expansions', 'Επεκτάσεις'),
            options: [
                { value: 'pok', label: label('Prophecy of Kings') },
                { value: 'te', label: label("Thunder's Edge") },
            ],
        },
    ],
    participantFields: [
        {
            key: 'faction',
            type: 'select',
            display: 'dropdown',
            // Only factions from the base game and the expansions chosen for this game are offered.
            filterBy: 'expansions',
            label: label('Faction', 'Φατρία'),
            options: factions,
            stats: true,
        },
    ],
};

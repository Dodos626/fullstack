const label = (en, el = en) => ({ en, el });

module.exports = {
    id: 'catan',
    name: label('Catan', 'Κατάν'),
    shortName: label('Catan', 'Κατάν'),
    formats: [
        {
            id: 'standard',
            name: label('Base game', 'Βασικό'),
            shapes: ['ffa'],
            defaultShape: 'ffa',
            // Base game is 3-4 players; the 5-6 player extension goes up to six.
            players: { ffa: { min: 2, max: 6 } },
            // Victory points decide the order; equal points share the place.
            scored: { ties: 'shared' },
            points: { win: 3, draw: 1, loss: 0, participation: 0, placement: [3, 2, 1, 0] },
            // CATAN Championship rules: three preliminary games at tables of 4 (3 when the
            // count does not divide), ranked by wins, then total VP, VP share and second
            // places; then a final table (semifinals of 4 tables from 29 players).
            tournament: { table: { ffa: { size: 4, min: 3 } }, rounds: 3, placement: [1, 0, 0, 0] },
        },
    ],
    score: { label: label('Victory points', 'Πόντοι νίκης'), short: label('VP', 'ΠΝ') },
    tournamentKinds: [
        {
            id: 'tournament',
            name: label('Tournament (CATAN rules)', 'Τουρνουά (κανόνες CATAN)'),
            structure: 'tables',
            scoring: 'vp',
            roundMinutes: 90,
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
            type: 'number',
            min: 3,
            max: 30,
            label: label('Points to win', 'Πόντοι για νίκη'),
        },
        {
            key: 'expansions',
            type: 'multiselect',
            label: label('Expansions', 'Επεκτάσεις'),
            options: [
                { value: '5-6', label: label('5-6 Player Extension', 'Επέκταση 5-6 παικτών') },
                { value: 'seafarers', label: label('Seafarers', 'Θαλασσοπόροι') },
                { value: 'cities-knights', label: label('Cities & Knights', 'Πόλεις & Ιππότες') },
                { value: 'traders-barbarians', label: label('Traders & Barbarians') },
                { value: 'explorers-pirates', label: label('Explorers & Pirates') },
            ],
            stats: true,
        },
    ],
    participantFields: [
        // Each worth 2 VP and held by at most one player at a time. Recorded only: the
        // victory points entered already include them.
        {
            key: 'longestRoad',
            type: 'flag',
            exclusive: true,
            label: label('Longest Road', 'Μακρύτερος δρόμος'),
            stats: true,
        },
        {
            key: 'largestArmy',
            type: 'flag',
            exclusive: true,
            label: label('Largest Army', 'Μεγαλύτερος στρατός'),
            stats: true,
        },
    ],
};

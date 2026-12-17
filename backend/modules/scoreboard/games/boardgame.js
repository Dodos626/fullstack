const catalog = require('./catalog/boardgames');

const label = (en, el = en) => ({ en, el });

module.exports = {
    id: 'boardgame',
    name: label('Board games', 'Επιτραπέζια'),
    shortName: label('Board games', 'Επιτραπέζια'),
    formats: [
        {
            id: 'competitive',
            name: label('Competitive (free-for-all)', 'Ανταγωνιστικό (όλοι εναντίον όλων)'),
            // Every game can be free-for-all, 1v1, teams or co-op.
            flexible: true,
            shapes: ['ffa', '1v1', 'teams', 'coop'],
            defaultShape: 'ffa',
            points: { win: 3, draw: 1, loss: 0, participation: 0, placement: [3, 2, 1, 0] },
        },
        {
            id: 'duel',
            name: label('Duel (1v1)', 'Μονομαχία (1v1)'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            points: { win: 3, draw: 1, loss: 0, participation: 0 },
        },
        {
            id: 'team',
            name: label('Team games', 'Ομαδικά'),
            shapes: ['teams'],
            defaultShape: 'teams',
            points: { win: 3, draw: 1, loss: 0, participation: 0 },
        },
        {
            id: 'coop',
            name: label('Co-op', 'Συνεργατικά'),
            shapes: ['coop'],
            defaultShape: 'coop',
            points: { win: 1, draw: 0, loss: 0, participation: 0 },
        },
    ],
    // Per-player end score (victory points etc.); labelled per title from the catalog.
    score: { label: label('Score', 'Σκορ') },
    catalog,
    tournamentKinds: [
        {
            id: 'game-night',
            name: label('Game night', 'Βραδιά επιτραπέζιων'),
            structure: 'manual',
            scoring: 'placement',
        },
        {
            id: 'league',
            name: label('League', 'Πρωτάθλημα'),
            structure: 'manual',
            scoring: 'placement',
        },
        {
            id: 'tournament',
            name: label('Tournament', 'Τουρνουά'),
            structure: 'pods',
            scoring: 'placement',
            roundMinutes: 90,
        },
    ],
    gameFields: [
        {
            key: 'title',
            type: 'card',
            lookup: 'boardgame',
            label: label('Game title', 'Τίτλος παιχνιδιού'),
            required: true,
            suggest: true,
            stats: true,
            filterable: true,
        },
        {
            key: 'durationMinutes',
            type: 'number',
            min: 1,
            max: 1440,
            label: label('Duration (minutes)', 'Διάρκεια (λεπτά)'),
        },
    ],
    participantFields: [
        {
            key: 'faction',
            type: 'text',
            dependsOn: 'title',
            label: label('Faction / character', 'Φατρία / χαρακτήρας'),
            suggest: true,
            stats: true,
        },
    ],
};

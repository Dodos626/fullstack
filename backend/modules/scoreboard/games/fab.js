const label = (en, el = en) => ({ en, el });

const matchPoints = { win: 3, draw: 1, loss: 0, participation: 0 };

module.exports = {
    id: 'fab',
    name: label('Flesh and Blood'),
    shortName: 'FaB',
    formats: [
        {
            id: 'cc',
            name: label('Classic Constructed'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            points: matchPoints,
        },
        {
            id: 'blitz',
            name: label('Blitz'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            points: matchPoints,
        },
    ],
    tournamentKinds: [
        {
            id: 'armory',
            name: label('Armory'),
            structure: 'swiss',
            scoring: 'fab',
            roundMinutes: 55,
        },
        {
            id: 'skirmish',
            name: label('Skirmish'),
            structure: 'swiss',
            scoring: 'fab',
            roundMinutes: 55,
        },
        {
            id: 'proquest',
            name: label('ProQuest'),
            structure: 'swiss',
            scoring: 'fab',
            roundMinutes: 55,
        },
        { id: 'league', name: label('League', 'Πρωτάθλημα'), structure: 'manual', scoring: 'fab' },
    ],
    gameFields: [],
    participantFields: [
        {
            key: 'hero',
            type: 'card',
            lookup: 'fab-hero',
            label: label('Hero', 'Ήρωας'),
            suggest: true,
            stats: true,
        },
    ],
};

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
            deck: { fields: ['hero'], label: ['hero'] },
            // Life counter: until a hero is picked; then the hero's own life.
            life: { start: 40, seats: 2, fromHero: true },
        },
        {
            id: 'blitz',
            name: label('Blitz'),
            shapes: ['1v1'],
            defaultShape: '1v1',
            points: matchPoints,
            deck: { fields: ['hero'], label: ['hero'] },
            life: { start: 20, seats: 2, fromHero: true },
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
        {
            id: 'round-robin',
            name: label('Round robin', 'Round robin (όλοι με όλους)'),
            structure: 'roundrobin',
            scoring: 'fab',
            roundMinutes: 55,
            cut: 0,
        },
        {
            id: 'single-elim',
            name: label('Single elimination', 'Νοκ-άουτ'),
            structure: 'elimination',
            scoring: 'fab',
            roundMinutes: 55,
        },
        {
            id: 'double-elim',
            name: label('Double elimination', 'Διπλό νοκ-άουτ'),
            structure: 'double',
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

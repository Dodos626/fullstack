import { buildUrl } from './apps';

const gamefinderUrl = buildUrl('gamefinder');
const scoreboardUrl = buildUrl('scoreboard');

const subApps = [
    {
        id: 'gamefinder',
        name: 'What the Hell Are We Playing?',
        description:
            'Create a room, discover everyone’s preferences privately, and let adaptive group voting find tonight’s Steam game.',
        url: gamefinderUrl,
        host: new URL(gamefinderUrl).host,
    },
    {
        id: 'scoreboard',
        name: 'Scoreboard',
        description:
            'Leaderboards, tournaments and game history for Magic: The Gathering and board game nights at your local store.',
        url: scoreboardUrl,
        host: new URL(scoreboardUrl).host,
    },
];

export { subApps };

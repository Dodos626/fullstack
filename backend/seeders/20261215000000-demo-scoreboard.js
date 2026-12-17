'use strict';

const bcrypt = require('bcrypt');

// Demo data for local development. Re-running is safe: it exits if the club already has leaderboards.
const PLACE_SLUG = 'lesxi-filon-fantastikou';

const players = [
    ['theo', 'Theo', 'Chalkidis'],
    ['maria', 'Maria', 'Papadopoulou'],
    ['nikos', 'Nikos', 'Georgiou'],
    ['eleni', 'Eleni', 'Dimitriou'],
    ['giorgos', 'Giorgos', 'Ioannou'],
    ['katerina', 'Katerina', 'Nikolaou'],
    ['dimitris', 'Dimitris', 'Vlachos'],
    ['sofia', 'Sofia', 'Antoniou'],
];

const commanders = {
    theo: 'Atraxa, Praetors\u2019 Voice',
    maria: 'Edgar Markov',
    nikos: 'The Ur-Dragon',
    eleni: 'Kenrith, the Returned King',
    giorgos: 'Krenko, Mob Boss',
    katerina: 'Meren of Clan Nel Toth',
    dimitris: 'Yuriko, the Tiger\u2019s Shadow',
    sofia: 'Lathril, Blade of the Elves',
};

const decks = ['Burn', 'Murktide', 'Amulet Titan', 'Living End', 'Yawgmoth', 'Rhinos'];
const boardgames = [
    {
        title: 'Root',
        factions: ['Marquise de Cat', 'Eyrie Dynasties', 'Woodland Alliance', 'Vagabond'],
    },
    { title: 'Wingspan', factions: [] },
    { title: 'Terraforming Mars', factions: ['Ecoline', 'Tharsis Republic', 'Helion', 'Credicor'] },
];
const brackets = ['2', '3', '3', '4'];
const ti4Factions = [
    'The Federation of Sol',
    'The Emirates of Hacan',
    'The Barony of Letnev',
    'The Arborec',
    'The Universities of Jol-Nar',
    'The Nomad',
];
const duneLeaders = [
    'Feyd-Rautha Harkonnen',
    'Gurney Halleck',
    'Lady Jessica',
    "Muad'Dib",
    'Princess Irulan',
    'Staban Tuek',
];
const fabHeroes = [
    'Dorinthea Ironsong',
    'Katsu, the Wanderer',
    'Bravo, Showstopper',
    'Prism, Sculptor of Arc Light',
    'Fai, Rising Rebellion',
    'Kano, Dracai of Aether',
];

// Deterministic pseudo-random sequence so the demo looks the same everywhere.
const random = (() => {
    let seed = 42;
    return () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };
})();
const shuffle = (list) =>
    list
        .map((value) => ({ value, key: random() }))
        .sort((a, b) => a.key - b.key)
        .map(({ value }) => value);

module.exports = {
    async up(queryInterface) {
        const sequelize = queryInterface.sequelize;
        const [existing] = await sequelize.query(
            `SELECT l.id FROM "ScoreboardLeaderboards" l
             JOIN "ScoreboardPlaces" p ON p.id = l."placeId" WHERE p.slug = :slug LIMIT 1`,
            { replacements: { slug: PLACE_SLUG } }
        );

        if (existing.length > 0) {
            return;
        }

        await sequelize.transaction(async (transaction) => {
            const now = new Date();
            const stamp = { createdAt: now, updatedAt: now };
            const insert = async (table, rows) => {
                const result = await queryInterface.bulkInsert(table, rows, {
                    transaction,
                    returning: true,
                });
                return result;
            };

            const [admin] = await sequelize.query(
                'SELECT id FROM "Users" WHERE role = \'admin\' ORDER BY id LIMIT 1',
                { transaction, type: sequelize.QueryTypes.SELECT }
            );
            const [member] = await sequelize.query(
                `INSERT INTO "Users" (email, username, "passwordHash", role, "createdAt", "updatedAt")
                 VALUES (NULL, 'theo', :hash, 'scoreboard', NOW(), NOW())
                 ON CONFLICT (username) DO UPDATE SET role = 'scoreboard'
                 RETURNING id`,
                {
                    replacements: { hash: await bcrypt.hash('Member123!', 10) },
                    transaction,
                    type: sequelize.QueryTypes.SELECT,
                }
            );
            const createdById = admin?.id ?? member.id;

            const [place] = await sequelize.query(
                `INSERT INTO "ScoreboardPlaces" (slug, name, description, location, active, "createdById", "createdAt", "updatedAt")
                 VALUES (:slug, 'Λέσχη Φίλων Φανταστικού', 'Weekly Commander nights, FNM, Flesh and Blood and board games.', 'Athens', true, :createdById, NOW(), NOW())
                 ON CONFLICT (slug) DO UPDATE SET description = EXCLUDED.description, location = EXCLUDED.location
                 RETURNING id`,
                {
                    replacements: { slug: PLACE_SLUG, createdById },
                    transaction,
                    type: sequelize.QueryTypes.SELECT,
                }
            );

            // Reuse demo players that already exist (e.g. after one was given a login).
            const existingPlayers = await sequelize.query(
                'SELECT id, username FROM "ScoreboardPlayers" WHERE username IN (:usernames)',
                {
                    replacements: { usernames: players.map(([username]) => username) },
                    transaction,
                    type: sequelize.QueryTypes.SELECT,
                }
            );
            const known = new Set(existingPlayers.map((row) => row.username));
            const missing = players.filter(([username]) => !known.has(username));
            const playerRows = [
                ...existingPlayers,
                ...(missing.length
                    ? await insert(
                          'ScoreboardPlayers',
                          missing.map(([username, firstName, lastName]) => ({
                              username,
                              firstName,
                              lastName,
                              userId: username === 'theo' ? member.id : null,
                              createdById,
                              ...stamp,
                          }))
                      )
                    : []),
            ];
            const ids = Object.fromEntries(playerRows.map((row) => [row.username, row.id]));

            const leaderboard = (
                placeId,
                slug,
                name,
                gameType,
                format,
                defaultShape,
                tags,
                pointsConfig
            ) => ({
                placeId,
                slug,
                name,
                description: null,
                gameType,
                format,
                defaultShape,
                tags: sequelize.literal(
                    `ARRAY[${tags.map((tag) => sequelize.escape(tag)).join(',')}]::varchar(40)[]`
                ),
                pointsConfig: JSON.stringify(pointsConfig),
                active: true,
                createdById,
                ...stamp,
            });
            const matchPoints = { win: 3, draw: 1, loss: 0, participation: 0 };
            const placementPoints = { ...matchPoints, placement: [3, 2, 1, 0] };
            const [commander, fnm, draft, board, fabCc, ti4, dune, catan] = await insert(
                'ScoreboardLeaderboards',
                [
                    leaderboard(
                        place.id,
                        'mtg-commander',
                        'MTG Commander',
                        'mtg',
                        'commander',
                        'ffa',
                        ['mtg', 'casual'],
                        {
                            win: 3,
                            draw: 1,
                            loss: 0,
                            participation: 1,
                            placement: [3, 0, 0, 0],
                        }
                    ),
                    leaderboard(
                        place.id,
                        'mtg-modern-fnm',
                        'MTG Modern FNM',
                        'mtg',
                        'modern',
                        '1v1',
                        ['mtg', 'competitive'],
                        matchPoints
                    ),
                    leaderboard(
                        place.id,
                        'mtg-draft',
                        'MTG Draft',
                        'mtg',
                        'draft',
                        '1v1',
                        ['mtg', 'limited'],
                        matchPoints
                    ),
                    leaderboard(
                        place.id,
                        'board-games',
                        'Board games',
                        'boardgame',
                        'competitive',
                        'ffa',
                        ['boardgames'],
                        {
                            win: 3,
                            draw: 1,
                            loss: 0,
                            participation: 0,
                            placement: [3, 2, 1, 0],
                        }
                    ),
                    leaderboard(
                        place.id,
                        'fab-classic-constructed',
                        'FaB Classic Constructed',
                        'fab',
                        'cc',
                        '1v1',
                        ['fab', 'competitive'],
                        matchPoints
                    ),
                    leaderboard(
                        place.id,
                        'twilight-imperium',
                        'Twilight Imperium',
                        'ti4',
                        'standard',
                        'ffa',
                        ['boardgames'],
                        placementPoints
                    ),
                    leaderboard(
                        place.id,
                        'dune-uprising',
                        'Dune: Imperium – Uprising',
                        'dune',
                        'uprising',
                        'ffa',
                        ['boardgames'],
                        placementPoints
                    ),
                    leaderboard(
                        place.id,
                        'catan',
                        'Catan',
                        'catan',
                        'standard',
                        'ffa',
                        ['boardgames'],
                        placementPoints
                    ),
                ]
            );

            const day = (offset, hour = 19) => {
                const date = new Date(now);
                date.setUTCDate(date.getUTCDate() - offset);
                date.setUTCHours(hour, 0, 0, 0);
                return date;
            };

            const games = [];
            const participants = [];
            const addGame = (game, entries) => {
                games.push({ game, entries });
            };
            const names = players.map(([username]) => username);

            // Commander nights: 4-player pods across the past weeks.
            for (let week = 8; week >= 1; week -= 1) {
                const pod = shuffle(names).slice(0, 4);
                const order = shuffle(pod);
                addGame(
                    {
                        leaderboardId: commander.id,
                        shape: 'ffa',
                        playedAt: day(week * 7, 20),
                        meta: { turns: 7 + Math.floor(random() * 6) },
                    },
                    order.map((username, index) => ({
                        playerId: ids[username],
                        placement: index + 1,
                        result: index === 0 ? 'win' : 'loss',
                        meta: {
                            commander: commanders[username],
                            bracket: brackets[index % brackets.length],
                        },
                    }))
                );
            }

            // Board game nights.
            for (let index = 0; index < 12; index += 1) {
                const table = shuffle(names).slice(0, 3 + (index % 2));
                const order = shuffle(table);
                const { title, factions } = boardgames[index % boardgames.length];
                const pool = shuffle(factions);
                addGame(
                    {
                        leaderboardId: board.id,
                        shape: 'ffa',
                        playedAt: day(3 + index * 4, 18),
                        meta: { title, durationMinutes: 45 + index * 10 },
                    },
                    order.map((username, position) => ({
                        playerId: ids[username],
                        placement: position + 1,
                        result: position === 0 ? 'win' : 'loss',
                        score: 12 - position * 2 - Math.floor(random() * 2),
                        meta: pool[position] ? { faction: pool[position] } : {},
                    }))
                );
            }

            // Victory point games: places follow the points (TI4 and Dune never tie).
            const scoredTable = (leaderboardId, offset, table, scores, metaFor, gameMeta) => {
                const ranked = table
                    .map((username, index) => ({ username, score: scores[index], index }))
                    .sort((a, b) => b.score - a.score);
                addGame(
                    { leaderboardId, shape: 'ffa', playedAt: day(offset, 18), meta: gameMeta },
                    ranked.map((entry) => {
                        const placement =
                            1 + ranked.filter((other) => other.score > entry.score).length;
                        const firsts = ranked.filter((other) => other.score === ranked[0].score);
                        return {
                            playerId: ids[entry.username],
                            placement,
                            result: placement > 1 ? 'loss' : firsts.length > 1 ? 'draw' : 'win',
                            score: entry.score,
                            meta: metaFor(entry.index),
                        };
                    })
                );
            };
            for (let index = 0; index < 4; index += 1) {
                const table = shuffle(names).slice(0, 5);
                const factions = shuffle(ti4Factions);
                scoredTable(
                    ti4.id,
                    6 + index * 14,
                    table,
                    [10, 8, 7, 5, 3],
                    (seat) => ({ faction: factions[seat] }),
                    { vpTarget: '10', expansions: ['pok'] }
                );
            }
            for (let index = 0; index < 6; index += 1) {
                const table = shuffle(names).slice(0, 4);
                const leaders = shuffle(duneLeaders);
                scoredTable(
                    dune.id,
                    4 + index * 6,
                    table,
                    [11, 9, 8, 6],
                    (seat) => ({ leader: leaders[seat] }),
                    {}
                );
            }
            for (let index = 0; index < 8; index += 1) {
                const table = shuffle(names).slice(0, 3 + (index % 2));
                const scores = [10, 8, index % 3 === 0 ? 8 : 7, 5].slice(0, table.length);
                scoredTable(
                    catan.id,
                    1 + index * 5,
                    table,
                    scores,
                    (seat) => ({
                        ...(seat === 0 ? { longestRoad: true } : {}),
                        ...(seat === 1 ? { largestArmy: true } : {}),
                    }),
                    { vpTarget: 10 }
                );
            }

            // Flesh and Blood Classic Constructed matches.
            for (let index = 0; index < 10; index += 1) {
                const [a, b] = shuffle(names);
                const heroA = fabHeroes[index % fabHeroes.length];
                const heroB = fabHeroes[(index * 3 + 1) % fabHeroes.length];
                addGame(
                    {
                        leaderboardId: fabCc.id,
                        shape: '1v1',
                        playedAt: day(2 + index * 3, 20),
                        meta: {},
                    },
                    [
                        { playerId: ids[a], placement: 1, result: 'win', meta: { hero: heroA } },
                        { playerId: ids[b], placement: 2, result: 'loss', meta: { hero: heroB } },
                    ]
                );
            }

            // Casual draft matches.
            for (let index = 0; index < 6; index += 1) {
                const [a, b] = shuffle(names);
                addGame(
                    {
                        leaderboardId: draft.id,
                        shape: '1v1',
                        playedAt: day(20 + index, 21),
                        meta: {},
                    },
                    [
                        {
                            playerId: ids[a],
                            placement: 1,
                            result: 'win',
                            meta: { colors: ['U', 'R'] },
                        },
                        {
                            playerId: ids[b],
                            placement: 2,
                            result: 'loss',
                            meta: { colors: ['G', 'W'] },
                        },
                    ]
                );
            }

            // A finished FNM with three Swiss rounds and a live one in round 2.
            const [finished, live] = await insert('ScoreboardTournaments', [
                {
                    leaderboardId: fnm.id,
                    name: 'FNM Modern',
                    kind: 'fnm',
                    status: 'finished',
                    currentRound: 3,
                    roundEndsAt: null,
                    startsAt: day(7, 18),
                    finishedAt: day(7, 23),
                    notes: null,
                    meta: '{}',
                    createdById,
                    ...stamp,
                },
                {
                    leaderboardId: fnm.id,
                    name: 'FNM Modern — tonight',
                    kind: 'fnm',
                    status: 'live',
                    currentRound: 2,
                    roundEndsAt: new Date(now.getTime() + 35 * 60_000),
                    startsAt: day(0, 18),
                    finishedAt: null,
                    notes: 'Best of 3, 50 minute rounds.',
                    meta: '{}',
                    createdById,
                    ...stamp,
                },
            ]);

            await insert('ScoreboardTournamentPlayers', [
                ...names.map((username) => ({
                    tournamentId: finished.id,
                    playerId: ids[username],
                    dropped: false,
                    meta: '{}',
                    ...stamp,
                })),
                ...names.map((username) => ({
                    tournamentId: live.id,
                    playerId: ids[username],
                    dropped: false,
                    meta: '{}',
                    ...stamp,
                })),
            ]);

            const deckOf = Object.fromEntries(
                names.map((username, index) => [username, decks[index % decks.length]])
            );
            const pairRound = (tournament, round, offsetHours, status = 'completed') => {
                const order = shuffle(names);
                for (let table = 0; table < order.length / 2; table += 1) {
                    const a = order[table * 2];
                    const b = order[table * 2 + 1];
                    const aWins = random() > 0.5;
                    const draw = status === 'completed' && random() > 0.9;
                    const result = (won) =>
                        status !== 'completed' ? null : draw ? 'draw' : won ? 'win' : 'loss';
                    addGame(
                        {
                            leaderboardId: fnm.id,
                            tournamentId: tournament.id,
                            round,
                            tableNumber: table + 1,
                            shape: '1v1',
                            status,
                            playedAt: new Date(
                                tournament.startsAt.getTime() + offsetHours * 3600_000
                            ),
                            meta: {},
                        },
                        [
                            {
                                playerId: ids[a],
                                placement: status !== 'completed' ? null : draw || aWins ? 1 : 2,
                                result: result(aWins),
                                score: status !== 'completed' ? null : draw ? 1 : aWins ? 2 : 1,
                                meta: { deck: deckOf[a] },
                            },
                            {
                                playerId: ids[b],
                                placement: status !== 'completed' ? null : draw || !aWins ? 1 : 2,
                                result: result(!aWins),
                                score: status !== 'completed' ? null : draw ? 1 : aWins ? 1 : 2,
                                meta: { deck: deckOf[b] },
                            },
                        ]
                    );
                }
            };

            pairRound({ ...finished, startsAt: day(7, 18) }, 1, 0);
            pairRound({ ...finished, startsAt: day(7, 18) }, 2, 1);
            pairRound({ ...finished, startsAt: day(7, 18) }, 3, 2);
            pairRound({ ...live, startsAt: day(0, 18) }, 1, 0);
            pairRound({ ...live, startsAt: day(0, 18) }, 2, 1, 'pending');

            for (const { game, entries } of games) {
                const [row] = await insert('ScoreboardGames', [
                    {
                        tournamentId: null,
                        round: null,
                        tableNumber: null,
                        status: 'completed',
                        notes: null,
                        createdById,
                        ...game,
                        meta: JSON.stringify(game.meta || {}),
                        ...stamp,
                    },
                ]);
                participants.push(
                    ...entries.map((entry) => ({
                        gameId: row.id,
                        team: null,
                        score: null,
                        ...entry,
                        meta: JSON.stringify(entry.meta || {}),
                        ...stamp,
                    }))
                );
            }

            await insert('ScoreboardGameParticipants', participants);
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query(
            `DELETE FROM "ScoreboardLeaderboards" WHERE "placeId" IN (SELECT id FROM "ScoreboardPlaces" WHERE slug = '${PLACE_SLUG}');
             DELETE FROM "ScoreboardPlayers" WHERE username IN (:usernames);
             DELETE FROM "Users" WHERE username = 'theo' AND role = 'scoreboard';`,
            { replacements: { usernames: players.map(([username]) => username) } }
        );
    },
};

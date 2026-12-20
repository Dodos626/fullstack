const catalog = require('./games/catalog/boardgames');
const { nightOf, longestWeekStreak } = require('./scoreboard.time');
const { key, opponentsOf, bracketRounds, roundPlayerIds } = require('./scoreboard.util');

// Achievement badges computed on the fly from completed games (no stored state).
// Games are plain stat games: { id, shape, playedAt, meta, leaderboard: { gameType, format },
// participants: [{ playerId, team, placement, result, score, meta }] }.
// Tournaments are finished events: { id, name, finishedAt, entrants: [playerId],
// championId, cut: [playerId], unbeaten: [playerId] } (unbeaten = no Swiss match lost).

const TIER_NAMES = ['bronze', 'silver', 'gold'];
const EPIC_MINUTES = 240;
const HIGH_SCORE_MIN_GAMES = 3;
const NEXT_LIMIT = 6;
const LANDSLIDE_MARGIN = 3;
const GROUPS = ['general', 'mtg', 'fab', 'boardgame', 'tournament'];

// Games before tournaments finishing at the same moment.
const byPlayedAt = (a, b) =>
    new Date(a.playedAt) - new Date(b.playedAt) ||
    (a.kind === 'tournament') - (b.kind === 'tournament') ||
    a.id - b.id;
const iso = (date) => new Date(date).toISOString();

const catalogMinutes = new Map();
for (const entry of catalog) {
    for (const name of [entry.name, ...(entry.aliases || [])]) {
        catalogMinutes.set(key(name), entry.minutes || 0);
    }
}

// Games with their own game type still count towards the board game badges, under a fixed title.
const DEDICATED_TITLES = {
    ti4: { standard: 'Twilight Imperium (4th Edition)' },
    dune: { imperium: 'Dune: Imperium', uprising: 'Dune: Imperium – Uprising' },
    catan: { standard: 'Catan' },
};
catalogMinutes.set(key(DEDICATED_TITLES.ti4.standard), 480);

const badgeGroup = (gameType) => (DEDICATED_TITLES[gameType] ? 'boardgame' : gameType);

// The board game title of a game, or '' when it is not a board game.
const boardTitle = (game) => {
    const { gameType, format } = game.leaderboard || {};
    if (gameType === 'boardgame') {
        return typeof game.meta?.title === 'string' ? game.meta.title.trim() : '';
    }
    return DEDICATED_TITLES[gameType]?.[format] || '';
};

const countBy = (map, id, label) => {
    const entry = map.get(id) || { label, count: 0 };
    entry.count += 1;
    map.set(id, entry);
    return entry;
};

const maxEntry = (map) => {
    let best = null;
    for (const entry of map.values()) {
        if (!best || entry.count > best.count) {
            best = entry;
        }
    }
    return best;
};

// value(state) returns the current progress; targets are tier thresholds (one target = no tiers).
// `gameType` badges only show as "up next" once the player has played that game.
const DEFINITIONS = [
    { id: 'firstGame', group: 'general', icon: 'dice', targets: [1], value: (s) => s.games },
    { id: 'firstWin', group: 'general', icon: 'trophy', targets: [1], value: (s) => s.wins },
    {
        id: 'gamesPlayed',
        group: 'general',
        icon: 'layers',
        targets: [10, 50, 100],
        value: (s) => s.games,
    },
    {
        id: 'winStreak',
        group: 'general',
        icon: 'flame',
        targets: [3, 5, 8],
        value: (s) => s.bestStreak,
    },
    {
        id: 'giantSlayer',
        group: 'general',
        icon: 'swords',
        targets: [1],
        value: (s) => s.giantSlain,
    },
    {
        // Game nights in club time (a night past midnight counts once).
        id: 'regular',
        group: 'general',
        icon: 'calendar',
        targets: [10, 25, 50],
        value: (s) => s.days.size,
    },
    {
        id: 'weeklyStreak',
        group: 'general',
        icon: 'repeat',
        targets: [3, 6, 12],
        value: (s) => longestWeekStreak(s.days),
    },

    {
        id: 'commanders',
        group: 'mtg',
        icon: 'crown',
        targets: [3, 10, 25],
        value: (s) => s.commanders.size,
    },
    {
        id: 'fiveColours',
        group: 'mtg',
        icon: 'palette',
        targets: [5],
        value: (s) => ['W', 'U', 'B', 'R', 'G'].filter((colour) => s.colours.has(colour)).length,
    },
    {
        id: 'podWins',
        group: 'mtg',
        icon: 'trophy',
        targets: [1, 10, 25],
        value: (s) => s.podWins,
    },
    { id: 'cedh', group: 'mtg', icon: 'zap', targets: [1], value: (s) => s.cedhWins },
    { id: 'underdog', group: 'mtg', icon: 'shield', targets: [1], value: (s) => s.underdogWins },
    { id: 'lastSeat', group: 'mtg', icon: 'hourglass', targets: [1], value: (s) => s.lastSeatWins },
    {
        id: 'oneDeck',
        group: 'mtg',
        icon: 'heart',
        targets: [10],
        value: (s) => maxEntry(s.commanders)?.count || 0,
        context: (s) => maxEntry(s.commanders)?.label,
    },

    { id: 'fabFirstWin', group: 'fab', icon: 'trophy', targets: [1], value: (s) => s.fabWins },
    {
        id: 'heroMastery',
        group: 'fab',
        icon: 'swords',
        targets: [5, 15, 30],
        value: (s) => maxEntry(s.heroes)?.count || 0,
        context: (s) => maxEntry(s.heroes)?.label,
    },
    { id: 'heroes', group: 'fab', icon: 'users', targets: [5], value: (s) => s.heroes.size },
    {
        id: 'bothFormats',
        group: 'fab',
        icon: 'layers',
        targets: [2],
        value: (s) => ['cc', 'blitz'].filter((format) => s.fabFormatWins.has(format)).length,
    },

    {
        id: 'titles',
        group: 'boardgame',
        icon: 'meeple',
        targets: [5, 15, 30],
        value: (s) => s.titles.size,
    },
    {
        id: 'highScore',
        group: 'boardgame',
        icon: 'star',
        targets: [1],
        value: (s) => (s.highScore ? 1 : 0),
        context: (s) => s.highScore?.title,
    },
    {
        id: 'coopVictory',
        group: 'boardgame',
        icon: 'users',
        targets: [1],
        value: (s) => s.coopWins,
    },
    {
        id: 'epicWin',
        group: 'boardgame',
        icon: 'hourglass',
        targets: [1],
        value: (s) => s.epicWins,
    },
    {
        id: 'factionExplorer',
        group: 'boardgame',
        icon: 'compass',
        targets: [5],
        value: (s) => s.bestFactionTitle?.count || 0,
        context: (s) => s.bestFactionTitle?.label,
    },
    {
        id: 'ti4Wins',
        group: 'boardgame',
        gameType: 'ti4',
        icon: 'crown',
        targets: [1, 3, 5],
        value: (s) => s.ti4Wins,
    },
    {
        id: 'duneLeaders',
        group: 'boardgame',
        gameType: 'dune',
        icon: 'users',
        targets: [3, 6, 10],
        value: (s) => s.duneLeaders.size,
    },
    {
        id: 'duneTeamWin',
        group: 'boardgame',
        gameType: 'dune',
        icon: 'shield',
        targets: [1],
        value: (s) => s.duneTeamWins,
    },
    {
        id: 'roadAndArmy',
        group: 'boardgame',
        gameType: 'catan',
        icon: 'swords',
        targets: [1],
        value: (s) => s.roadAndArmy,
    },
    {
        id: 'landslide',
        group: 'boardgame',
        gameType: 'catan',
        icon: 'zap',
        targets: [1],
        value: (s) => s.landslides,
    },

    {
        id: 'firstTournament',
        group: 'tournament',
        icon: 'swords',
        targets: [1],
        value: (s) => s.tournaments,
    },
    {
        id: 'champion',
        group: 'tournament',
        icon: 'trophy',
        targets: [1, 3, 5],
        value: (s) => s.championships,
        context: (s) => s.lastChampionship,
    },
    { id: 'topCut', group: 'tournament', icon: 'star', targets: [1], value: (s) => s.topCuts },
    {
        id: 'unbeatenSwiss',
        group: 'tournament',
        icon: 'shield',
        targets: [1],
        value: (s) => s.unbeaten,
    },
];

const emptyState = () => ({
    games: 0,
    wins: 0,
    streak: 0,
    bestStreak: 0,
    giantSlain: 0,
    days: new Set(),
    commanders: new Map(),
    colours: new Set(),
    podWins: 0,
    cedhWins: 0,
    underdogWins: 0,
    fabWins: 0,
    heroes: new Map(),
    fabFormatWins: new Set(),
    titles: new Set(),
    highScore: null,
    coopWins: 0,
    epicWins: 0,
    factions: new Map(),
    bestFactionTitle: null,
    lastSeatWins: 0,
    ti4Wins: 0,
    duneLeaders: new Set(),
    duneTeamWins: 0,
    roadAndArmy: 0,
    landslides: 0,
    tournaments: 0,
    championships: 0,
    lastChampionship: null,
    topCuts: 0,
    unbeaten: 0,
    gameTypes: new Set(),
});

const tierOf = (definition, index) =>
    definition.targets.length > 1 ? TIER_NAMES[index] || TIER_NAMES.at(-1) : null;

// Applies one of the player's games to the running state.
const applyGame = (state, game, self, context) => {
    const won = self.result === 'win';
    const gameType = game.leaderboard?.gameType;
    const format = game.leaderboard?.format;
    const meta = self.meta || {};

    state.games += 1;
    state.wins += won ? 1 : 0;
    state.streak = won ? state.streak + 1 : 0;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.days.add(nightOf(game.playedAt));
    state.gameTypes.add(gameType);

    const opponents = opponentsOf(game, self);
    if (won && context.leaderId && opponents.some((entry) => entry.playerId === context.leaderId)) {
        state.giantSlain += 1;
    }

    if (gameType === 'mtg') {
        if (key(meta.commander)) {
            countBy(state.commanders, key(meta.commander), meta.commander.trim());
        }
        for (const colour of Array.isArray(meta.colors) ? meta.colors : []) {
            state.colours.add(colour);
        }
        if (won && format === 'commander') {
            state.podWins += game.shape === 'ffa' ? 1 : 0;
            state.cedhWins += String(meta.bracket) === '5' ? 1 : 0;

            const mine = Number(meta.bracket);
            const theirs = opponents.map((entry) => Number(entry.meta?.bracket));
            if (
                mine &&
                theirs.length &&
                theirs.every((bracket) => Number.isFinite(bracket) && bracket > mine)
            ) {
                state.underdogWins += 1;
            }

            // Seat order is kept on pod tables: the last seat takes the first turn last.
            const pod = game.participants.length;
            if (game.shape === 'ffa' && pod >= 3 && Number(meta.seat) === pod) {
                state.lastSeatWins += 1;
            }
        }
    }

    if (gameType === 'fab') {
        if (key(meta.hero)) {
            countBy(state.heroes, key(meta.hero), meta.hero.trim());
        }
        if (won) {
            state.fabWins += 1;
            state.fabFormatWins.add(format);
        }
    }

    if (badgeGroup(gameType) === 'boardgame') {
        const titleName = boardTitle(game);
        const title = key(titleName);
        const faction = meta.faction || meta.leader;
        if (title) {
            state.titles.add(title);
        }
        state.coopWins += won && game.shape === 'coop' ? 1 : 0;

        const minutes = Math.max(
            Number(game.meta?.durationMinutes) || 0,
            catalogMinutes.get(title) || 0
        );
        state.epicWins += won && minutes >= EPIC_MINUTES ? 1 : 0;

        if (title && key(faction)) {
            const byTitle = state.factions.get(title) || new Set();
            byTitle.add(key(faction));
            state.factions.set(title, byTitle);
            if (!state.bestFactionTitle || byTitle.size > state.bestFactionTitle.count) {
                state.bestFactionTitle = { label: titleName, count: byTitle.size };
            }
        }

        if (context.highScore && !state.highScore) {
            state.highScore = { title: titleName };
        }
    }

    if (won && gameType === 'ti4') {
        state.ti4Wins += 1;
    }

    if (won && gameType === 'dune') {
        if (key(meta.leader)) {
            state.duneLeaders.add(key(meta.leader));
        }
        state.duneTeamWins += format === 'uprising' && game.shape === 'teams' ? 1 : 0;
    }

    if (gameType === 'catan') {
        state.roadAndArmy += meta.longestRoad && meta.largestArmy ? 1 : 0;
        const others = game.participants
            .filter((entry) => entry !== self && entry.score != null)
            .map((entry) => Number(entry.score));
        const mine = Number(self.score);
        if (
            won &&
            self.score != null &&
            others.length &&
            mine - Math.max(...others) >= LANDSLIDE_MARGIN
        ) {
            state.landslides += 1;
        }
    }
};

const applyTournament = (state, tournament, playerId) => {
    state.tournaments += 1;
    if (tournament.championId === playerId) {
        state.championships += 1;
        state.lastChampionship = tournament.name || null;
    }
    state.topCuts += (tournament.cut || []).includes(playerId) ? 1 : 0;
    state.unbeaten += (tournament.unbeaten || []).includes(playerId) ? 1 : 0;
};

// Tracks club-wide context (most wins so far, best score per title) across every game.
const createContext = () => ({ wins: new Map(), leaderId: null, scores: new Map() });

const updateContext = (context, game) => {
    for (const participant of game.participants) {
        if (participant.result === 'win') {
            context.wins.set(
                participant.playerId,
                (context.wins.get(participant.playerId) || 0) + 1
            );
        }
    }
    let best = null;
    for (const [playerId, wins] of context.wins) {
        if (!best || wins > best.wins) {
            best = { playerId, wins };
        }
    }
    context.leaderId = best?.playerId ?? null;

    const title = key(boardTitle(game));
    if (title) {
        const record = context.scores.get(title) || { games: 0, best: null };
        const scores = game.participants
            .filter((entry) => entry.score != null)
            .map((entry) => Number(entry.score))
            .filter(Number.isFinite);
        if (scores.length) {
            record.games += 1;
            record.best = Math.max(record.best ?? -Infinity, ...scores);
        }
        context.scores.set(title, record);
    }
};

// True when the player's score sets a new record for the title (strictly above every earlier and
// same-game score), once the title has enough scored games for the record to mean something.
const isHighScore = (context, game, self) => {
    const title = key(boardTitle(game));
    if (!title || self.score == null) {
        return false;
    }
    const mine = Number(self.score);
    const record = context.scores.get(title) || { games: 0, best: null };
    const others = game.participants
        .filter((entry) => entry !== self && entry.score != null)
        .map((entry) => Number(entry.score));
    return (
        Number.isFinite(mine) &&
        record.games + 1 >= HIGH_SCORE_MIN_GAMES &&
        (record.best === null || mine > record.best) &&
        others.every((score) => mine > score)
    );
};

// `isVisible({ gameId } | { tournamentId })` hides tiers earned on leaderboards the viewer can't
// see; everything is still computed from every game, so dates match for every viewer.
const computeBadges = (
    games,
    playerId,
    { allGames, tournaments = [], isVisible = () => true } = {}
) => {
    const own = new Set(games.map((game) => game.id));
    const timeline = new Map((allGames || []).map((game) => [game.id, game]));
    for (const game of games) {
        timeline.set(game.id, game);
    }
    const events = tournaments
        .filter((tournament) => tournament.entrants?.includes(playerId))
        .map((tournament) => ({
            kind: 'tournament',
            id: tournament.id,
            playedAt: tournament.finishedAt,
            tournament,
        }));

    const state = emptyState();
    const context = createContext();
    const reached = new Map(DEFINITIONS.map((definition) => [definition.id, []]));
    const groups = new Set(['general']);

    const reach = (source, playedAt) => {
        for (const definition of DEFINITIONS) {
            const tiers = reached.get(definition.id);
            const value = definition.value(state);
            while (
                tiers.length < definition.targets.length &&
                value >= definition.targets[tiers.length]
            ) {
                tiers.push({
                    earnedAt: iso(playedAt),
                    ...source,
                    context: definition.context?.(state) || undefined,
                });
            }
        }
    };

    for (const game of [...timeline.values(), ...events].sort(byPlayedAt)) {
        if (game.kind === 'tournament') {
            groups.add('tournament');
            applyTournament(state, game.tournament, playerId);
            reach({ tournamentId: game.id }, game.playedAt);
            continue;
        }
        const self = own.has(game.id)
            ? game.participants.find((entry) => entry.playerId === playerId && entry.result)
            : null;

        if (self) {
            if (game.leaderboard?.gameType) {
                groups.add(badgeGroup(game.leaderboard.gameType));
            }
            applyGame(state, game, self, {
                leaderId: context.leaderId === playerId ? null : context.leaderId,
                highScore: isHighScore(context, game, self),
            });
            if (game.tournamentId) {
                groups.add('tournament');
            }
            reach({ gameId: game.id }, game.playedAt);
        }

        updateContext(context, game);
    }

    const earned = [];
    const next = [];
    const history = [];

    for (const definition of DEFINITIONS) {
        const allTiers = reached.get(definition.id);
        const tiers = allTiers.filter((tier) =>
            isVisible(tier.gameId ? { gameId: tier.gameId } : { tournamentId: tier.tournamentId })
        );
        const value = definition.value(state);
        const base = { id: definition.id, group: definition.group, icon: definition.icon };

        allTiers.forEach((tier, index) => {
            if (!tiers.includes(tier)) {
                return;
            }
            history.push({
                ...base,
                tier: tierOf(definition, index),
                earnedAt: tier.earnedAt,
                ...(tier.gameId ? { gameId: tier.gameId } : {}),
                ...(tier.tournamentId ? { tournamentId: tier.tournamentId } : {}),
                ...(tier.context ? { context: tier.context } : {}),
            });
        });

        if (tiers.length) {
            const index = allTiers.indexOf(tiers.at(-1));
            const context = definition.context?.(state) || allTiers[index].context;
            earned.push({
                ...base,
                tier: tierOf(definition, index),
                earnedAt: allTiers[index].earnedAt,
                progress: { value, target: definition.targets[index] },
                ...(context ? { context } : {}),
            });
        }

        if (
            allTiers.length < definition.targets.length &&
            groups.has(definition.group) &&
            (!definition.gameType || state.gameTypes.has(definition.gameType))
        ) {
            const target = definition.targets[allTiers.length];
            const context = definition.context?.(state);
            next.push({
                ...base,
                tier: tierOf(definition, allTiers.length),
                earnedAt: null,
                progress: { value, target },
                ...(context ? { context } : {}),
            });
        }
    }

    earned.sort((a, b) => new Date(b.earnedAt) - new Date(a.earnedAt));
    history.sort((a, b) => new Date(a.earnedAt) - new Date(b.earnedAt));
    next.sort(
        (a, b) =>
            b.progress.value / b.progress.target - a.progress.value / a.progress.target ||
            a.progress.target - b.progress.target
    );

    return {
        groups: GROUPS.filter((group) => groups.has(group)),
        earned,
        next: next.slice(0, NEXT_LIMIT),
        history,
        total: DEFINITIONS.reduce((sum, definition) => sum + definition.targets.length, 0),
    };
};

// What a finished tournament means for badges, from a tournament detail (getTournament):
// who played, the champion (cut final winner, else the only player ranked first), who made
// the cut, and who went through 1v1 Swiss rounds (two or more matches) without a loss and
// without dropping.
const tournamentResult = (detail) => {
    const cutRounds = (detail.rounds || []).filter((round) => round.phase === 'cut');
    const elimination = ['elimination', 'double'].includes(detail.structure?.structure);
    const leaders = (detail.standings || []).filter((row) => row.rank === 1 && row.games > 0);
    const champion =
        elimination || cutRounds.length
            ? (detail.bracket?.championId ?? null)
            : leaders.length === 1
              ? leaders[0].playerId
              : (detail.bracket?.championId ?? null);
    const cut = new Set(
        cutRounds.flatMap((round) => [
            ...round.games.flatMap((game) => game.participants.map((entry) => entry.playerId)),
            ...(round.byes || []),
        ])
    );
    if (elimination) {
        for (const round of bracketRounds(detail.bracket)) {
            roundPlayerIds(round).forEach((playerId) => playerId && cut.add(playerId));
        }
    }
    const dropped = new Set([
        ...(detail.entrants || []).filter((entry) => entry.dropped).map((entry) => entry.id),
        ...(detail.standings || []).filter((row) => row.dropped).map((row) => row.playerId),
    ]);
    const oneOnOne = ['swiss', 'draft'].includes(detail.structure?.structure);
    return {
        id: detail.tournament.id,
        name: detail.tournament.name,
        finishedAt: detail.tournament.finishedAt || detail.tournament.startsAt,
        entrants: [
            ...new Set([
                ...(detail.standings || [])
                    .filter((row) => row.games > 0)
                    .map((row) => row.playerId),
                ...cut,
            ]),
        ],
        championId: champion,
        cut: [...cut],
        unbeaten: oneOnOne
            ? (detail.standings || [])
                  .filter(
                      (row) =>
                          row.losses === 0 &&
                          row.games - (row.byes || 0) >= 2 &&
                          !dropped.has(row.playerId)
                  )
                  .map((row) => row.playerId)
            : [],
    };
};

module.exports = { computeBadges, boardTitle, tournamentResult };

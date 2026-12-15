const catalog = require('./games/catalog/boardgames');

// Achievement badges computed on the fly from completed games (no stored state).
// Games are plain stat games: { id, shape, playedAt, meta, leaderboard: { gameType, format },
// participants: [{ playerId, team, placement, result, score, meta }] }.

const TIER_NAMES = ['bronze', 'silver', 'gold'];
const EPIC_MINUTES = 240;
const HIGH_SCORE_MIN_GAMES = 3;
const NEXT_LIMIT = 6;

const byPlayedAt = (a, b) => new Date(a.playedAt) - new Date(b.playedAt) || a.id - b.id;
const key = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
const dayOf = (date) => new Date(date).toISOString().slice(0, 10);
const iso = (date) => new Date(date).toISOString();

const catalogMinutes = new Map();
for (const entry of catalog) {
    for (const name of [entry.name, ...(entry.aliases || [])]) {
        catalogMinutes.set(key(name), entry.minutes || 0);
    }
}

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

const opponentsOf = (game, self) =>
    game.participants.filter(
        (other) =>
            other.playerId !== self.playerId &&
            other.result &&
            game.shape !== 'coop' &&
            (game.shape !== 'teams' || other.team !== self.team)
    );

// value(state) returns the current progress; targets are tier thresholds (one target = no tiers).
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
        id: 'regular',
        group: 'general',
        icon: 'calendar',
        targets: [10],
        value: (s) => s.days.size,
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
    state.days.add(dayOf(game.playedAt));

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

    if (gameType === 'boardgame') {
        const title = key(game.meta?.title);
        if (title) {
            state.titles.add(title);
        }
        state.coopWins += won && game.shape === 'coop' ? 1 : 0;

        const minutes = Math.max(
            Number(game.meta?.durationMinutes) || 0,
            catalogMinutes.get(title) || 0
        );
        state.epicWins += won && minutes >= EPIC_MINUTES ? 1 : 0;

        if (title && key(meta.faction)) {
            const byTitle = state.factions.get(title) || new Set();
            byTitle.add(key(meta.faction));
            state.factions.set(title, byTitle);
            if (!state.bestFactionTitle || byTitle.size > state.bestFactionTitle.count) {
                state.bestFactionTitle = { label: game.meta.title.trim(), count: byTitle.size };
            }
        }

        if (context.highScore && !state.highScore) {
            state.highScore = { title: game.meta.title.trim() };
        }
    }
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

    const title = key(game.meta?.title);
    if (game.leaderboard?.gameType === 'boardgame' && title) {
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
    const title = key(game.meta?.title);
    if (game.leaderboard?.gameType !== 'boardgame' || !title || self.score == null) {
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

const computeBadges = (games, playerId, { allGames } = {}) => {
    const own = new Set(games.map((game) => game.id));
    const timeline = new Map((allGames || []).map((game) => [game.id, game]));
    for (const game of games) {
        timeline.set(game.id, game);
    }

    const state = emptyState();
    const context = createContext();
    const reached = new Map(DEFINITIONS.map((definition) => [definition.id, []]));
    const groups = new Set(['general']);

    for (const game of [...timeline.values()].sort(byPlayedAt)) {
        const self = own.has(game.id)
            ? game.participants.find((entry) => entry.playerId === playerId && entry.result)
            : null;

        if (self) {
            if (game.leaderboard?.gameType) {
                groups.add(game.leaderboard.gameType);
            }
            applyGame(state, game, self, {
                leaderId: context.leaderId === playerId ? null : context.leaderId,
                highScore: isHighScore(context, game, self),
            });

            for (const definition of DEFINITIONS) {
                const tiers = reached.get(definition.id);
                const value = definition.value(state);
                while (
                    tiers.length < definition.targets.length &&
                    value >= definition.targets[tiers.length]
                ) {
                    tiers.push({
                        earnedAt: iso(game.playedAt),
                        context: definition.context?.(state) || undefined,
                    });
                }
            }
        }

        updateContext(context, game);
    }

    const earned = [];
    const next = [];
    const history = [];

    for (const definition of DEFINITIONS) {
        const tiers = reached.get(definition.id);
        const value = definition.value(state);
        const base = { id: definition.id, group: definition.group, icon: definition.icon };

        tiers.forEach((tier, index) => {
            history.push({
                ...base,
                tier: tierOf(definition, index),
                earnedAt: tier.earnedAt,
                ...(tier.context ? { context: tier.context } : {}),
            });
        });

        if (tiers.length) {
            const index = tiers.length - 1;
            const context = definition.context?.(state) || tiers[index].context;
            earned.push({
                ...base,
                tier: tierOf(definition, index),
                earnedAt: tiers[index].earnedAt,
                progress: { value, target: definition.targets[index] },
                ...(context ? { context } : {}),
            });
        }

        if (tiers.length < definition.targets.length && groups.has(definition.group)) {
            const target = definition.targets[tiers.length];
            const context = definition.context?.(state);
            next.push({
                ...base,
                tier: tierOf(definition, tiers.length),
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
        groups: ['general', 'mtg', 'fab', 'boardgame'].filter((group) => groups.has(group)),
        earned,
        next: next.slice(0, NEXT_LIMIT),
        history,
        total: DEFINITIONS.reduce((sum, definition) => sum + definition.targets.length, 0),
    };
};

module.exports = { computeBadges, BADGE_DEFINITIONS: DEFINITIONS };

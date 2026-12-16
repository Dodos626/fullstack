const { pointsFor } = require('./scoreboard.results');

// All functions take plain completed games shaped as
// { id, shape, playedAt, meta, pointsConfig, participants: [{ playerId, team, placement, result, meta }] }

const RESULT_CODE = { win: 'W', draw: 'D', loss: 'L' };

const byPlayedAt = (a, b) => new Date(a.playedAt) - new Date(b.playedAt) || a.id - b.id;

const emptyRow = (playerId) => ({
    playerId,
    games: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    points: 0,
    winRate: 0,
    streak: null,
    bestWinStreak: 0,
    form: [],
    lastPlayedAt: null,
});

const streakFromResults = (results) => {
    if (results.length === 0) {
        return { streak: null, bestWinStreak: 0 };
    }

    let best = 0;
    let run = 0;

    for (const result of results) {
        run = result === 'win' ? run + 1 : 0;
        best = Math.max(best, run);
    }

    const last = results.at(-1);
    let count = 0;

    for (let index = results.length - 1; index >= 0 && results[index] === last; index -= 1) {
        count += 1;
    }

    return { streak: { type: RESULT_CODE[last], count }, bestWinStreak: best };
};

const computeStandings = (games) => {
    const rows = new Map();
    const history = new Map();

    for (const game of [...games].sort(byPlayedAt)) {
        for (const participant of game.participants) {
            if (!participant.result) {
                continue;
            }

            const row = rows.get(participant.playerId) || emptyRow(participant.playerId);
            row.games += 1;
            row.wins += participant.result === 'win' ? 1 : 0;
            row.draws += participant.result === 'draw' ? 1 : 0;
            row.losses += participant.result === 'loss' ? 1 : 0;
            row.points += pointsFor(game.pointsConfig, game.shape, participant);
            row.lastPlayedAt = game.playedAt;
            rows.set(participant.playerId, row);

            const results = history.get(participant.playerId) || [];
            results.push(participant.result);
            history.set(participant.playerId, results);
        }
    }

    const standings = [...rows.values()].map((row) => {
        const results = history.get(row.playerId);
        return {
            ...row,
            winRate: row.games ? Math.round((row.wins / row.games) * 1000) / 10 : 0,
            ...streakFromResults(results),
            form: results.slice(-5).map((result) => RESULT_CODE[result]),
        };
    });

    standings.sort(
        (a, b) =>
            b.points - a.points ||
            b.winRate - a.winRate ||
            b.wins - a.wins ||
            a.games - b.games ||
            a.playerId - b.playerId
    );

    let rank = 0;
    standings.forEach((row, index) => {
        const previous = standings[index - 1];
        if (!previous || previous.points !== row.points || previous.winRate !== row.winRate) {
            rank = index + 1;
        }
        row.rank = rank;
    });

    return standings;
};

const opponentsOf = (game, participant) =>
    game.participants.filter((other) => {
        if (other.playerId === participant.playerId || !other.result) {
            return false;
        }

        return game.shape !== 'teams' || other.team !== participant.team;
    });

const computeHeadToHead = (games, playerId) => {
    const records = new Map();

    for (const game of games) {
        if (game.shape === 'coop') {
            continue;
        }

        const self = game.participants.find((participant) => participant.playerId === playerId);

        if (!self?.result) {
            continue;
        }

        for (const opponent of opponentsOf(game, self)) {
            const record = records.get(opponent.playerId) || {
                playerId: opponent.playerId,
                games: 0,
                wins: 0,
                draws: 0,
                losses: 0,
            };
            record.games += 1;

            if (self.placement < opponent.placement) {
                record.wins += 1;
            } else if (self.placement > opponent.placement) {
                record.losses += 1;
            } else {
                record.draws += 1;
            }

            records.set(opponent.playerId, record);
        }
    }

    return [...records.values()].sort((a, b) => b.games - a.games || b.wins - a.wins);
};

const addValueStat = (stats, key, value, won) => {
    const values = Array.isArray(value) ? value : [value];
    const bucket = stats[key] || new Map();

    for (const entry of values) {
        if (entry === undefined || entry === null || entry === '') {
            continue;
        }

        const id = typeof entry === 'string' ? entry.trim() : String(entry);
        const current = bucket.get(id.toLowerCase()) || { value: id, games: 0, wins: 0 };
        current.games += 1;
        current.wins += won ? 1 : 0;
        bucket.set(id.toLowerCase(), current);
    }

    stats[key] = bucket;
};

const computeFieldStats = (
    games,
    { gameFieldKeys = [], participantFieldKeys = [], playerId } = {}
) => {
    const stats = {};

    for (const game of games) {
        const participants = game.participants.filter(
            (participant) =>
                participant.result && (playerId === undefined || participant.playerId === playerId)
        );

        for (const participant of participants) {
            const won = participant.result === 'win';

            for (const key of participantFieldKeys) {
                addValueStat(stats, key, participant.meta?.[key], won);
            }

            for (const key of gameFieldKeys) {
                addValueStat(stats, key, game.meta?.[key], won);
            }
        }
    }

    return Object.fromEntries(
        Object.entries(stats).map(([key, bucket]) => [
            key,
            [...bucket.values()]
                .map((entry) => ({
                    ...entry,
                    winRate: Math.round((entry.wins / entry.games) * 1000) / 10,
                }))
                .sort((a, b) => b.games - a.games || b.wins - a.wins)
                .slice(0, 25),
        ])
    );
};

// Distinct values of each game field with how many games used them, grouped
// case-insensitively like the filter itself, most used first.
const computeFilterOptions = (games, keys = []) =>
    Object.fromEntries(
        keys.map((key) => {
            const bucket = new Map();
            for (const game of games) {
                const raw = game.meta?.[key];
                const value = typeof raw === 'string' ? raw.trim() : '';
                if (!value) {
                    continue;
                }
                const current = bucket.get(value.toLowerCase()) || { value, games: 0 };
                current.games += 1;
                bucket.set(value.toLowerCase(), current);
            }
            return [
                key,
                [...bucket.values()].sort(
                    (a, b) => b.games - a.games || a.value.localeCompare(b.value)
                ),
            ];
        })
    );

const rate = (wins, games) => (games ? Math.round((wins / games) * 1000) / 10 : 0);
const average = (values) =>
    values.length
        ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100
        : null;
const monthKey = (date) => new Date(date).toISOString().slice(0, 7);

const lastMonths = (count, now = new Date()) => {
    const months = [];
    const cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    for (let index = 0; index < count; index += 1) {
        months.unshift(cursor.toISOString().slice(0, 7));
        cursor.setUTCMonth(cursor.getUTCMonth() - 1);
    }
    return months;
};

const longestRun = (results, type) => {
    let best = 0;
    let run = 0;
    for (const result of results) {
        run = result === type ? run + 1 : 0;
        best = Math.max(best, run);
    }
    return best;
};

// Who finished ahead of whom when two players met as opponents.
const meetingOutcome = (a, b) => {
    if (a.placement < b.placement) {
        return 'a';
    }
    if (a.placement > b.placement) {
        return 'b';
    }
    return 'draw';
};

const emptyRecord = () => ({ games: 0, aWins: 0, bWins: 0, draws: 0 });

const addValueRecord = (map, value, outcome) => {
    const values = Array.isArray(value) ? value : [value];
    for (const entry of values) {
        if (entry === undefined || entry === null || entry === '') {
            continue;
        }
        const label = String(entry).trim();
        const key = label.toLowerCase();
        const record = map.get(key) || { value: label, ...emptyRecord() };
        record.games += 1;
        record.aWins += outcome === 'a' ? 1 : 0;
        record.bWins += outcome === 'b' ? 1 : 0;
        record.draws += outcome === 'draw' ? 1 : 0;
        map.set(key, record);
    }
};

const sortedRecords = (map) => [...map.values()].sort((x, y) => y.games - x.games).slice(0, 15);

// One-on-one rivalry between players a and b across the given games.
const computeRivalry = (games, a, b, { gameFieldKeys = [], participantFieldKeys = [] } = {}) => {
    const record = emptyRecord();
    const together = { games: 0, wins: 0, losses: 0, draws: 0 };
    const byLeaderboard = new Map();
    const byGameValue = Object.fromEntries(gameFieldKeys.map((key) => [key, new Map()]));
    const aPicks = Object.fromEntries(participantFieldKeys.map((key) => [key, new Map()]));
    const bPicks = Object.fromEntries(participantFieldKeys.map((key) => [key, new Map()]));
    const aPlacements = [];
    const bPlacements = [];
    const aGameWins = { count: 0 };
    const bGameWins = { count: 0 };
    const timeline = [];
    const outcomes = [];

    for (const game of [...games].sort(byPlayedAt)) {
        const pa = game.participants.find((entry) => entry.playerId === a && entry.result);
        const pb = game.participants.find((entry) => entry.playerId === b && entry.result);

        if (!pa || !pb) {
            continue;
        }

        const teammates = game.shape === 'coop' || (game.shape === 'teams' && pa.team === pb.team);

        if (teammates) {
            together.games += 1;
            together.wins += pa.result === 'win' ? 1 : 0;
            together.losses += pa.result === 'loss' ? 1 : 0;
            together.draws += pa.result === 'draw' ? 1 : 0;
            continue;
        }

        const outcome = meetingOutcome(pa, pb);
        outcomes.push(outcome);
        record.games += 1;
        record.aWins += outcome === 'a' ? 1 : 0;
        record.bWins += outcome === 'b' ? 1 : 0;
        record.draws += outcome === 'draw' ? 1 : 0;
        aGameWins.count += pa.result === 'win' ? 1 : 0;
        bGameWins.count += pb.result === 'win' ? 1 : 0;

        const leaderboardRecord = byLeaderboard.get(game.leaderboardId) || {
            leaderboardId: game.leaderboardId,
            ...emptyRecord(),
        };
        leaderboardRecord.games += 1;
        leaderboardRecord.aWins += outcome === 'a' ? 1 : 0;
        leaderboardRecord.bWins += outcome === 'b' ? 1 : 0;
        leaderboardRecord.draws += outcome === 'draw' ? 1 : 0;
        byLeaderboard.set(game.leaderboardId, leaderboardRecord);

        for (const key of gameFieldKeys) {
            addValueRecord(byGameValue[key], game.meta?.[key], outcome);
        }
        for (const key of participantFieldKeys) {
            addValueRecord(aPicks[key], pa.meta?.[key], outcome);
            addValueRecord(bPicks[key], pb.meta?.[key], outcome);
        }

        if (game.shape === 'ffa') {
            aPlacements.push(pa.placement);
            bPlacements.push(pb.placement);
        }

        timeline.push({
            gameId: game.id,
            leaderboardId: game.leaderboardId,
            playedAt: game.playedAt,
            shape: game.shape,
            size: game.participants.length,
            outcome,
            aPlacement: pa.placement,
            bPlacement: pb.placement,
            aResult: pa.result,
            bResult: pb.result,
        });
    }

    const lastOutcome = outcomes.at(-1);
    let currentCount = 0;
    for (
        let index = outcomes.length - 1;
        index >= 0 && outcomes[index] === lastOutcome;
        index -= 1
    ) {
        currentCount += 1;
    }

    return {
        record: {
            ...record,
            aRate: rate(record.aWins, record.games),
            bRate: rate(record.bWins, record.games),
        },
        gameWins: { a: aGameWins.count, b: bGameWins.count },
        together: { ...together, winRate: rate(together.wins, together.games) },
        streak: lastOutcome ? { holder: lastOutcome, count: currentCount } : null,
        longestStreak: { a: longestRun(outcomes, 'a'), b: longestRun(outcomes, 'b') },
        averagePlacement: { a: average(aPlacements), b: average(bPlacements) },
        byLeaderboard: [...byLeaderboard.values()].sort((x, y) => y.games - x.games),
        byGameValue: Object.fromEntries(
            Object.entries(byGameValue).map(([key, map]) => [key, sortedRecords(map)])
        ),
        aPicks: Object.fromEntries(
            Object.entries(aPicks).map(([key, map]) => [key, sortedRecords(map)])
        ),
        bPicks: Object.fromEntries(
            Object.entries(bPicks).map(([key, map]) => [key, sortedRecords(map)])
        ),
        firstMeeting: timeline[0]?.playedAt || null,
        lastMeeting: timeline.at(-1)?.playedAt || null,
        timeline: timeline.reverse().slice(0, 50),
    };
};

// Deeper per-player analysis: shapes, pod sizes, finishing positions, activity and trends.
const computePlayerInsights = (games, playerId, { now = new Date() } = {}) => {
    const ordered = [...games].sort(byPlayedAt);
    const byShape = {};
    const byPodSize = {};
    const byGameType = {};
    const placements = {};
    const ffaPlacements = [];
    const results = [];
    const monthly = new Map(
        lastMonths(12, now).map((month) => [month, { month, games: 0, wins: 0, points: 0 }])
    );
    const days = new Set();
    const pointsTimeline = [];
    let cumulative = 0;

    for (const game of ordered) {
        const self = game.participants.find((entry) => entry.playerId === playerId && entry.result);
        if (!self) {
            continue;
        }

        const won = self.result === 'win';
        const points = pointsFor(game.pointsConfig, game.shape, self);
        results.push(self.result);
        days.add(new Date(game.playedAt).toISOString().slice(0, 10));

        const shape = byShape[game.shape] || { games: 0, wins: 0, draws: 0, losses: 0 };
        shape.games += 1;
        shape.wins += won ? 1 : 0;
        shape.draws += self.result === 'draw' ? 1 : 0;
        shape.losses += self.result === 'loss' ? 1 : 0;
        byShape[game.shape] = shape;

        const gameType = game.leaderboard?.gameType;
        if (gameType) {
            const entry = byGameType[gameType] || { games: 0, wins: 0 };
            entry.games += 1;
            entry.wins += won ? 1 : 0;
            byGameType[gameType] = entry;
        }

        if (game.shape === 'ffa') {
            const size = game.participants.length;
            const pod = byPodSize[size] || { size, games: 0, wins: 0, placements: [] };
            pod.games += 1;
            pod.wins += won ? 1 : 0;
            pod.placements.push(self.placement);
            byPodSize[size] = pod;
            ffaPlacements.push(self.placement);
            placements[self.placement] = (placements[self.placement] || 0) + 1;
        }

        const month = monthly.get(monthKey(game.playedAt));
        if (month) {
            month.games += 1;
            month.wins += won ? 1 : 0;
            month.points += points;
        }

        cumulative += points;
        pointsTimeline.push({ playedAt: game.playedAt, points: cumulative, result: self.result });
    }

    const withRates = (map) =>
        Object.fromEntries(
            Object.entries(map).map(([key, value]) => [
                key,
                { ...value, winRate: rate(value.wins, value.games) },
            ])
        );

    return {
        byShape: withRates(byShape),
        byGameType: withRates(byGameType),
        byPodSize: Object.values(byPodSize)
            .map((pod) => ({
                size: pod.size,
                games: pod.games,
                wins: pod.wins,
                winRate: rate(pod.wins, pod.games),
                averagePlacement: average(pod.placements),
                // Expected win rate if everyone were equal, to show over/under performance.
                expectedWinRate: rate(1, pod.size),
            }))
            .sort((x, y) => x.size - y.size),
        placements,
        averagePlacement: average(ffaPlacements),
        longestLosingStreak: longestRun(results, 'loss'),
        monthly: [...monthly.values()].map((entry) => ({
            ...entry,
            winRate: rate(entry.wins, entry.games),
        })),
        pointsTimeline: pointsTimeline.slice(-60),
        daysPlayed: days.size,
        firstPlayedAt:
            ordered.find((game) => game.participants.some((entry) => entry.playerId === playerId))
                ?.playedAt || null,
    };
};

// Pick nemesis (worst record) and favourite opponent (best record) with a minimum number of meetings.
const pickRivals = (headToHead, minimum = 3) => {
    const eligible = headToHead
        .filter((entry) => entry.games >= minimum)
        .map((entry) => ({ ...entry, winRate: rate(entry.wins, entry.games) }));

    if (eligible.length === 0) {
        return { nemesis: null, favouriteOpponent: null, mostPlayed: headToHead[0] || null };
    }

    const byRate = [...eligible].sort((x, y) => x.winRate - y.winRate || y.games - x.games);
    return {
        nemesis: byRate[0].winRate < 50 ? byRate[0] : null,
        favouriteOpponent: byRate.at(-1).winRate > 50 ? byRate.at(-1) : null,
        mostPlayed: headToHead[0] || null,
    };
};

// Leaderboard-wide insights: activity, table sizes, numeric field averages and top rivalries.
const computeLeaderboardInsights = (games, { numericKeys = [], now = new Date() } = {}) => {
    const monthly = new Map(lastMonths(12, now).map((month) => [month, { month, games: 0 }]));
    const pairs = new Map();
    const sizes = [];
    const numeric = Object.fromEntries(numericKeys.map((key) => [key, []]));
    const firstPlaceDistribution = {};

    for (const game of games) {
        const month = monthly.get(monthKey(game.playedAt));
        if (month) {
            month.games += 1;
        }
        sizes.push(game.participants.length);

        for (const key of numericKeys) {
            const value = Number(game.meta?.[key]);
            if (Number.isFinite(value)) {
                numeric[key].push(value);
            }
        }

        const players = game.participants.filter((entry) => entry.result);
        for (let i = 0; i < players.length; i += 1) {
            for (let j = i + 1; j < players.length; j += 1) {
                let [x, y] = [players[i], players[j]];
                if (game.shape === 'coop' || (game.shape === 'teams' && x.team === y.team)) {
                    continue;
                }
                if (x.playerId > y.playerId) {
                    [x, y] = [y, x];
                }
                const key = `${x.playerId}:${y.playerId}`;
                const pair = pairs.get(key) || {
                    aId: x.playerId,
                    bId: y.playerId,
                    ...emptyRecord(),
                };
                const outcome = meetingOutcome(x, y);
                pair.games += 1;
                pair.aWins += outcome === 'a' ? 1 : 0;
                pair.bWins += outcome === 'b' ? 1 : 0;
                pair.draws += outcome === 'draw' ? 1 : 0;
                pairs.set(key, pair);
            }
        }

        if (game.shape === 'ffa') {
            const size = game.participants.length;
            firstPlaceDistribution[size] = (firstPlaceDistribution[size] || 0) + 1;
        }
    }

    return {
        monthly: [...monthly.values()],
        averageTableSize: average(sizes),
        numeric: Object.fromEntries(
            Object.entries(numeric)
                .filter(([, values]) => values.length)
                .map(([key, values]) => [
                    key,
                    {
                        average: average(values),
                        min: Math.min(...values),
                        max: Math.max(...values),
                        games: values.length,
                    },
                ])
        ),
        rivalries: [...pairs.values()]
            .sort(
                (x, y) =>
                    y.games - x.games || Math.abs(x.aWins - x.bWins) - Math.abs(y.aWins - y.bWins)
            )
            .slice(0, 8),
        podSizes: firstPlaceDistribution,
    };
};

module.exports = {
    computeStandings,
    computeHeadToHead,
    computeFieldStats,
    computeFilterOptions,
    streakFromResults,
    computeRivalry,
    computePlayerInsights,
    computeLeaderboardInsights,
    pickRivals,
};

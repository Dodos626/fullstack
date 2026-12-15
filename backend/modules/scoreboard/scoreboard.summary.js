const { computeHeadToHead, pickRivals } = require('./scoreboard.stats');
const { computeBadges } = require('./scoreboard.badges');

// Year in review ("Wrapped") for one player, from plain completed stat games.

const byPlayedAt = (a, b) => new Date(a.playedAt) - new Date(b.playedAt) || a.id - b.id;
const rate = (wins, games) => (games ? Math.round((wins / games) * 1000) / 10 : 0);
const yearOf = (date) => new Date(date).getUTCFullYear();
const dayOf = (date) => new Date(date).toISOString().slice(0, 10);

const yearsPlayed = (games, playerId) =>
    [
        ...new Set(
            games
                .filter((game) =>
                    game.participants.some((entry) => entry.playerId === playerId && entry.result)
                )
                .map((game) => yearOf(game.playedAt))
        ),
    ].sort((a, b) => b - a);

const tally = (map, id, label, won) => {
    const entry = map.get(id) || { name: label, games: 0, wins: 0 };
    entry.games += 1;
    entry.wins += won ? 1 : 0;
    map.set(id, entry);
};

const top = (map) =>
    [...map.values()].sort((a, b) => b.games - a.games || b.wins - a.wins)[0] || null;

const computeSummary = (games, playerId, year, { allGames } = {}) => {
    const inYear = games
        .filter((game) => yearOf(game.playedAt) === year)
        .filter((game) =>
            game.participants.some((entry) => entry.playerId === playerId && entry.result)
        )
        .sort(byPlayedAt);

    const totals = { games: 0, wins: 0, draws: 0, losses: 0, winRate: 0, daysPlayed: 0 };
    let minutes = 0;
    const days = new Map();
    const months = new Array(12).fill(0);
    const weekdays = new Array(7).fill(0);
    const byGameType = new Map();
    const commanders = new Map();
    const heroes = new Map();
    const titles = new Map();
    let streak = 0;
    let longestWinStreak = 0;

    for (const game of inYear) {
        const self = game.participants.find((entry) => entry.playerId === playerId);
        const won = self.result === 'win';
        const date = new Date(game.playedAt);
        const gameType = game.leaderboard?.gameType;

        totals.games += 1;
        totals.wins += won ? 1 : 0;
        totals.draws += self.result === 'draw' ? 1 : 0;
        totals.losses += self.result === 'loss' ? 1 : 0;
        minutes += Number(game.meta?.durationMinutes) || 0;

        const day = days.get(dayOf(date)) || { date: dayOf(date), games: 0, wins: 0 };
        day.games += 1;
        day.wins += won ? 1 : 0;
        days.set(day.date, day);
        months[date.getUTCMonth()] += 1;
        weekdays[date.getUTCDay()] += 1;

        streak = won ? streak + 1 : 0;
        longestWinStreak = Math.max(longestWinStreak, streak);

        if (gameType) {
            const entry = byGameType.get(gameType) || { gameType, games: 0, wins: 0 };
            entry.games += 1;
            entry.wins += won ? 1 : 0;
            byGameType.set(gameType, entry);
        }

        const commander = self.meta?.commander;
        if (gameType === 'mtg' && typeof commander === 'string' && commander.trim()) {
            tally(commanders, commander.trim().toLowerCase(), commander.trim(), won);
        }
        const hero = self.meta?.hero;
        if (gameType === 'fab' && typeof hero === 'string' && hero.trim()) {
            tally(heroes, hero.trim().toLowerCase(), hero.trim(), won);
        }
        const title = game.meta?.title;
        if (gameType === 'boardgame' && typeof title === 'string' && title.trim()) {
            tally(titles, title.trim().toLowerCase(), title.trim(), won);
        }
    }

    totals.winRate = rate(totals.wins, totals.games);
    totals.daysPlayed = days.size;
    totals.hoursPlayed = Math.round((minutes / 60) * 10) / 10;

    const busiest = Math.max(...months);
    const favourite = Math.max(...weekdays);
    const bestNight = [...days.values()]
        .filter((day) => day.wins > 0)
        .sort((a, b) => b.wins - a.wins || b.games - a.games || a.date.localeCompare(b.date))[0];

    const headToHead = computeHeadToHead(inYear, playerId);
    const rivals = pickRivals(headToHead);
    const boardGame = top(titles);

    const badges = computeBadges(games, playerId, { allGames });
    const badgesEarnedThisYear = badges.history.filter((badge) => yearOf(badge.earnedAt) === year);

    return {
        year,
        totals,
        busiestMonth: totals.games ? { month: months.indexOf(busiest) + 1, games: busiest } : null,
        // 0 = Sunday … 6 = Saturday
        favouriteDay: totals.games
            ? { weekday: weekdays.indexOf(favourite), games: favourite }
            : null,
        byGameType: [...byGameType.values()]
            .map((entry) => ({ ...entry, winRate: rate(entry.wins, entry.games) }))
            .sort((a, b) => b.games - a.games),
        topCommander: top(commanders),
        topHero: top(heroes),
        topBoardGame: boardGame
            ? { title: boardGame.name, games: boardGame.games, wins: boardGame.wins }
            : null,
        mostPlayedOpponent: rivals.mostPlayed,
        nemesis: rivals.nemesis,
        favouriteOpponent: rivals.favouriteOpponent,
        longestWinStreak,
        bestNight: bestNight
            ? { date: bestNight.date, wins: bestNight.wins, games: bestNight.games }
            : null,
        badgesEarnedThisYear,
        firsts: {
            firstGameAt: inYear[0]?.playedAt ? new Date(inYear[0].playedAt).toISOString() : null,
            lastGameAt: inYear.at(-1)?.playedAt
                ? new Date(inYear.at(-1).playedAt).toISOString()
                : null,
        },
    };
};

module.exports = { computeSummary, yearsPlayed };

const { computeHeadToHead, pickRivals } = require('./scoreboard.stats');
const { computeBadges, boardTitle } = require('./scoreboard.badges');
const { nightOf, yearOf, weekdayOf } = require('./scoreboard.time');
const {
    rate,
    byPlayedAt,
    key,
    tally: count,
    bracketRounds,
    roundPlayerIds,
} = require('./scoreboard.util');

// Year in review ("Wrapped") for one player, from plain completed stat games. Years, months,
// days and weekdays are those of the club night (Athens time, past midnight still counts).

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

const tally = (map, label, won) => {
    const entry = map.get(key(label)) || { name: label.trim(), games: 0, wins: 0 };
    entry.games += 1;
    entry.wins += won ? 1 : 0;
    map.set(key(label), entry);
};

const top = (map) =>
    [...map.values()].sort((a, b) => b.games - a.games || b.wins - a.wins)[0] || null;

// Badges come from `badgeGames` (the player's games on every leaderboard, so they match the
// profile) when given, else from `games`.
const computeSummary = (
    games,
    playerId,
    year,
    { allGames, tournaments, isVisible, badgeGames } = {}
) => {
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
    const monthWins = new Array(12).fill(0);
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
        const night = nightOf(game.playedAt);
        const month = Number(night.slice(5, 7)) - 1;
        const gameType = game.leaderboard?.gameType;

        count(totals, self.result);
        minutes += Number(game.meta?.durationMinutes) || 0;

        const day = days.get(night) || { date: night, games: 0, wins: 0 };
        day.games += 1;
        day.wins += won ? 1 : 0;
        days.set(night, day);
        months[month] += 1;
        monthWins[month] += won ? 1 : 0;
        weekdays[weekdayOf(night)] += 1;

        streak = won ? streak + 1 : 0;
        longestWinStreak = Math.max(longestWinStreak, streak);

        if (gameType) {
            const entry = byGameType.get(gameType) || { gameType, games: 0, wins: 0 };
            entry.games += 1;
            entry.wins += won ? 1 : 0;
            byGameType.set(gameType, entry);
        }

        if (gameType === 'mtg' && key(self.meta?.commander)) {
            tally(commanders, self.meta.commander, won);
        }
        if (gameType === 'fab' && key(self.meta?.hero)) {
            tally(heroes, self.meta.hero, won);
        }
        const title = boardTitle(game);
        if (key(title)) {
            tally(titles, title, won);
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

    const badges = computeBadges(badgeGames || games, playerId, {
        allGames,
        tournaments,
        isVisible,
    });
    const badgesEarnedThisYear = badges.history.filter((badge) => yearOf(badge.earnedAt) === year);

    return {
        year,
        totals,
        busiestMonth: totals.games ? { month: months.indexOf(busiest) + 1, games: busiest } : null,
        monthly: months.map((count, index) => ({
            month: index + 1,
            games: count,
            wins: monthWins[index],
        })),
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

// Where a player finished one tournament, from its getTournament() bracket and standings:
// { place, top } where `top` means "made the top `place`" (knocked out in a cut round of
// that many players); otherwise `place` is the rank in the standings. Null if unplaced.
const tournamentFinish = ({ bracket, standings }, playerId) => {
    if (bracket && !bracket.projected) {
        if (bracket.championId === playerId) {
            return { place: 1, top: false };
        }
        const last = bracketRounds(bracket)
            .filter((round) => roundPlayerIds(round).includes(playerId))
            .at(-1);
        if (last) {
            // Elimination events count the table the player lost at; Swiss cuts the whole round.
            const players = bracket.sections
                ? last.tables.find((table) =>
                      table.slots?.some((slot) => slot.playerId === playerId)
                  )?.slots?.length || 2
                : roundPlayerIds(last).length;
            // Losing a two-player final is a plain second place.
            return players === 2 ? { place: 2, top: false } : { place: players, top: true };
        }
    }
    const row = (standings || []).find((entry) => entry.playerId === playerId);
    return row?.rank && row.games > 0 ? { place: row.rank, top: false } : null;
};

// Tournament tile for the year: events entered, titles won and the best finish.
// `events` is [{ id, name, finished, finish }] with `finish` from tournamentFinish().
const summarizeTournaments = (events) => {
    const placed = events.filter((event) => event.finished && event.finish);
    const best = [...placed].sort(
        (a, b) => a.finish.place - b.finish.place || Number(a.finish.top) - Number(b.finish.top)
    )[0];
    return {
        entered: events.length,
        titles: placed.filter((event) => event.finish.place === 1 && !event.finish.top).length,
        bestFinish: best ? { ...best.finish, tournamentId: best.id, name: best.name } : null,
    };
};

module.exports = { computeSummary, yearsPlayed, tournamentFinish, summarizeTournaments };

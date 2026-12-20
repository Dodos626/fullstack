// Club time: the club meets in Athens, and a game night that runs past midnight is still
// one night, so dates shift back NIGHT_OFFSET_HOURS before taking the Athens calendar day.
const CLUB_TIME_ZONE = 'Europe/Athens';
const NIGHT_OFFSET_HOURS = 6;

const dayFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone: CLUB_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

// "2026-12-20" for the game night a moment belongs to.
const nightOf = (date) =>
    dayFormat.format(new Date(new Date(date).getTime() - NIGHT_OFFSET_HOURS * 3_600_000));

// "2026-12" for the month of that game night.
const monthOf = (date) => nightOf(date).slice(0, 7);

// 2026 for the year of that game night (New Year's night belongs to the old year).
const yearOf = (date) => Number(nightOf(date).slice(0, 4));

// 0 = Sunday … 6 = Saturday, for a night such as "2026-12-20".
const weekdayOf = (night) => new Date(`${night}T00:00:00Z`).getUTCDay();

// Monday of the week of a night, as a day number since 1970, so consecutive weeks differ by 7.
const weekOf = (night) => {
    const days = Math.floor(Date.parse(`${night}T00:00:00Z`) / 86_400_000);
    // 1970-01-01 was a Thursday; shift so Monday starts the week.
    return days - ((days + 3) % 7);
};

// Longest run of consecutive weeks among a set of nights.
const longestWeekStreak = (nights) => {
    const weeks = [...new Set([...nights].map(weekOf))].sort((a, b) => a - b);
    let best = 0;
    let run = 0;
    weeks.forEach((week, index) => {
        run = index && week - weeks[index - 1] === 7 ? run + 1 : 1;
        best = Math.max(best, run);
    });
    return best;
};

// Start and end (exclusive) of a club month, as Dates, widened by the night offset so the
// early hours after the month's last night still count.
const monthRange = (month) => {
    const [year, number] = month.split('-').map(Number);
    // Athens is UTC+2 or +3; querying a few hours wider and filtering with monthOf is exact.
    return {
        from: new Date(Date.UTC(year, number - 1, 1) - 6 * 3_600_000),
        to: new Date(Date.UTC(year, number, 1) + (NIGHT_OFFSET_HOURS + 3) * 3_600_000),
    };
};

// Same for a club year; filter the results with yearOf.
const yearRange = (year) => ({
    from: new Date(Date.UTC(year, 0, 1) - 6 * 3_600_000),
    to: new Date(Date.UTC(year + 1, 0, 1) + (NIGHT_OFFSET_HOURS + 3) * 3_600_000),
});

const previousMonth = (month) => {
    const [year, number] = month.split('-').map(Number);
    return number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, '0')}`;
};

// The last `count` club months up to the one `now` is in, oldest first.
const lastMonths = (count, now = new Date()) => {
    const months = [monthOf(now)];
    while (months.length < count) {
        months.unshift(previousMonth(months[0]));
    }
    return months;
};

module.exports = {
    CLUB_TIME_ZONE,
    NIGHT_OFFSET_HOURS,
    nightOf,
    monthOf,
    yearOf,
    weekdayOf,
    weekOf,
    longestWeekStreak,
    monthRange,
    yearRange,
    previousMonth,
    lastMonths,
};

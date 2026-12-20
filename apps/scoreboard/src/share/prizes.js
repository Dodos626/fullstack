// Standings rows of players who played, each with their prize (or null). Players sharing a
// place (3-4 in a bracket) cover all of it, so a prize for 4th still shows; each gets the
// first prize within their shared places.
export const withPrizes = (standings = [], prizes = []) => {
    const prizeOf = new Map(prizes.map((entry) => [entry.place, entry.prize]));
    const played = standings.filter((row) => row.games > 0);
    return played.map((row) => {
        const tied = played.filter((other) => other.rank === row.rank).length;
        const places = Array.from({ length: tied }, (_, index) => row.rank + index);
        const place = places.find((at) => prizeOf.has(at));
        return { ...row, prize: place ? prizeOf.get(place) : null };
    });
};

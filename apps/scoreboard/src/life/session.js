// Life counter sessions: plain objects saved on the phone, changed only through these
// functions. A session is one game (or one best-of match) at one table:
// { id, leaderboard, shape, start, fromHero, locked, tournament, game, bestOf, games,
//   matchEnded, seats: [{ key, player, meta, start, life, out, touched }], upright,
//   lastOut, history, createdAt, updatedAt }
// `seat.out` is { group, auto } once the player is out: players knocked out within
// GROUP_MS of the first one in a group share a place. `auto` marks a knock-out by reaching
// 0 life, which a later life gain takes back.
import { matchScore } from '../forms/record/state.js';

export const GROUP_MS = 4000;
export const SETTLE_MS = 1500;
export const MAX_SEATS = 12;
const HISTORY = 40;

let sequence = 0;
const newKey = () => `${Date.now().toString(36)}${(sequence++).toString(36)}`;

const leaderboardSnapshot = (leaderboard) => ({
    id: leaderboard.id,
    name: leaderboard.name,
    slug: leaderboard.slug,
    gameType: leaderboard.gameType,
    format: leaderboard.format,
    mode: leaderboard.mode,
});

const playerSnapshot = (player) =>
    player
        ? {
              id: player.id,
              username: player.username,
              displayName: player.displayName,
              firstName: player.firstName,
              lastName: player.lastName,
          }
        : null;

const newSeat = (start, player = null, meta = {}) => ({
    key: newKey(),
    player: playerSnapshot(player),
    meta,
    carried: false,
    start,
    life: start,
    out: null,
    touched: false,
});

// Seats a new game opens with: 2 for 1v1, the format's default (Commander 4) otherwise,
// or as many as the players given. `players` and `metas` fill seats in order.
export const createSession = ({
    leaderboard,
    life,
    shape,
    bestOf = 1,
    players = [],
    metas = [],
    tournament = null,
    game = null,
    needsWinner = false,
    minSeats = 2,
    maxSeats = MAX_SEATS,
    now = Date.now(),
}) => {
    const start = life?.start ?? 20;
    const max = shape === '1v1' ? 2 : Math.min(MAX_SEATS, maxSeats);
    const count =
        shape === '1v1' ? 2 : Math.min(max, Math.max(minSeats, players.length, life?.seats ?? 2));
    return {
        id: newKey(),
        leaderboard: leaderboardSnapshot(leaderboard),
        life: life || null,
        shape,
        start,
        fromHero: Boolean(life?.fromHero),
        minSeats: shape === '1v1' ? 2 : minSeats,
        maxSeats: max,
        // Elimination tables can't end in a draw.
        needsWinner,
        // Tournament tables arrive with their players, who can't change.
        locked: Boolean(game),
        tournament: tournament ? { id: tournament.id, name: tournament.name } : null,
        game: game ? { id: game.id, tableNumber: game.tableNumber, round: game.round } : null,
        bestOf: shape === '1v1' ? bestOf : 1,
        games: [],
        matchEnded: false,
        seats: Array.from({ length: count }, (_, index) =>
            newSeat(start, players[index] || null, metas[index] || {})
        ),
        upright: false,
        lastOut: null,
        history: [],
        createdAt: now,
        updatedAt: now,
    };
};

const touch = (session, changes) => ({ ...session, ...changes, updatedAt: Date.now() });

const mapSeat = (session, key, change) =>
    touch(session, {
        seats: session.seats.map((seat) => (seat.key === key ? change(seat) : seat)),
    });

// Saves the current seats so the next change can be undone.
export const remember = (session) =>
    touch(session, {
        history: [...session.history, { seats: session.seats, lastOut: session.lastOut }].slice(
            -HISTORY
        ),
    });

export const undo = (session) => {
    const last = session.history.at(-1);
    return last
        ? touch(session, {
              seats: last.seats,
              lastOut: last.lastOut,
              history: session.history.slice(0, -1),
          })
        : session;
};

export const canUndo = (session) => session.history.length > 0;

export const adjust = (session, key, delta) =>
    mapSeat(session, key, (seat) => ({ ...seat, life: seat.life + delta, touched: true }));

// The group a knock-out at `now` joins: the latest one if it began within GROUP_MS.
const groupAt = (session, now) =>
    session.lastOut && now - session.lastOut.at < GROUP_MS
        ? session.lastOut
        : { group: (session.lastOut?.group ?? 0) + 1, at: now };

export const knockOut = (session, key, { now = Date.now(), auto = false } = {}) => {
    const seat = session.seats.find((entry) => entry.key === key);
    if (!seat || seat.out) {
        return session;
    }
    const lastOut = groupAt(session, now);
    return {
        ...mapSeat(session, key, (entry) => ({
            ...entry,
            out: { group: lastOut.group, auto },
        })),
        lastOut,
    };
};

export const backIn = (session, key) => mapSeat(session, key, (seat) => ({ ...seat, out: null }));

// After a burst of taps settles: 0 or less knocks the player out; climbing back above 0
// brings back a player who went out that way.
export const settle = (session, keys, now = Date.now()) =>
    keys.reduce((current, key) => {
        const seat = current.seats.find((entry) => entry.key === key);
        if (!seat) {
            return current;
        }
        if (!seat.out && seat.life <= 0) {
            return knockOut(current, key, { now, auto: true });
        }
        if (seat.out?.auto && seat.life > 0) {
            return backIn(current, key);
        }
        return current;
    }, session);

export const setPlayer = (session, key, player) =>
    mapSeat(session, key, (seat) => ({ ...seat, player: playerSnapshot(player) }));

// `carried`: the details come from the player's last game, not chosen at the table.
export const setMeta = (session, key, meta, { carried = false } = {}) =>
    mapSeat(session, key, (seat) => ({ ...seat, meta, carried }));

// A seat's own starting life (a FaB hero's). Untouched seats start over from it.
export const setSeatStart = (session, key, start) =>
    mapSeat(session, key, (seat) =>
        seat.touched ? { ...seat, start } : { ...seat, start, life: start }
    );

// A Flesh and Blood hero was chosen (or cleared): the seat starts at the hero's life, or at
// the format's default without one. `heroFor` remembers which hero that life is for.
export const setHeroLife = (session, key, hero, health) => {
    const next = setSeatStart(session, key, health ?? session.start);
    return mapSeat(next, key, (seat) => ({ ...seat, heroFor: hero || null }));
};

// Everyone's starting life; seats already in play keep their life.
export const setStart = (session, start) =>
    touch(session, {
        start,
        seats: session.seats.map((seat) =>
            seat.touched ? { ...seat, start } : { ...seat, start, life: start }
        ),
    });

// Adds seats, or removes untouched empty seats from the end.
export const setSeatCount = (session, count) => {
    const target = Math.max(session.minSeats, Math.min(session.maxSeats ?? MAX_SEATS, count));
    if (session.locked || session.shape === '1v1' || target === session.seats.length) {
        return session;
    }
    if (target > session.seats.length) {
        return touch(session, {
            seats: [
                ...session.seats,
                ...Array.from({ length: target - session.seats.length }, () =>
                    newSeat(session.start)
                ),
            ],
        });
    }
    const seats = [...session.seats];
    while (seats.length > target) {
        const index = seats.findLastIndex(removable);
        if (index < 0) {
            break;
        }
        seats.splice(index, 1);
    }
    return touch(session, { seats });
};

export const removable = (seat) => !seat.touched && !seat.out;

export const removeSeat = (session, key) =>
    session.locked ||
    session.shape === '1v1' ||
    session.seats.length <= session.minSeats ||
    !removable(session.seats.find((seat) => seat.key === key) || {})
        ? session
        : touch(session, { seats: session.seats.filter((seat) => seat.key !== key) });

export const resetLife = (session) =>
    touch(remember(session), {
        lastOut: null,
        seats: session.seats.map((seat) => ({
            ...seat,
            life: seat.start,
            out: null,
            touched: false,
        })),
    });

export const alive = (session) => session.seats.filter((seat) => !seat.out);

// Players still in, then each group of knocked-out players, latest group first.
export const standings = (session) => {
    const groups = [
        ...new Set(session.seats.filter((seat) => seat.out).map((seat) => seat.out.group)),
    ].sort((a, b) => b - a);
    return {
        alive: alive(session),
        out: groups.map((group) => session.seats.filter((seat) => seat.out?.group === group)),
    };
};

// The place each knocked-out seat has so far (players still in have none yet).
export const placesSoFar = (session) => {
    const { alive: inPlay, out } = standings(session);
    const places = {};
    let place = inPlay.length + 1;
    for (const group of out) {
        for (const seat of group) {
            places[seat.key] = place;
        }
        place += group.length;
    }
    return places;
};

// The result as places per seat key. With more than one player still in, the result needs
// `winner` (a seat key: the others still in share the next place) or `draw` (they share 1st).
// Everyone out at the same moment is a draw, unless `winner` picks one of them.
// `joint` ranks everyone after a single winner as joint 2nd.
export const resultOf = (session, { winner = null, draw = false, joint = false } = {}) => {
    const { alive: inPlay, out } = standings(session);
    let tiers = [inPlay, ...out].filter((tier) => tier.length);
    const top = tiers[0];
    if (top.length > 1) {
        if (!draw && top.some((seat) => seat.key === winner)) {
            tiers = [
                top.filter((seat) => seat.key === winner),
                top.filter((seat) => seat.key !== winner),
                ...tiers.slice(1),
            ];
        } else if (!draw && inPlay.length > 0) {
            return { decided: false, placements: {}, tiers: [], draw: false, winner: null };
        }
    }
    if (joint && canJoint(tiers)) {
        tiers = [tiers[0], tiers.slice(1).flat()];
    }
    const placements = {};
    let place = 1;
    for (const tier of tiers) {
        for (const seat of tier) {
            placements[seat.key] = place;
        }
        place += tier.length;
    }
    const isDraw = tiers[0].length > 1;
    return {
        decided: true,
        placements,
        tiers,
        draw: isDraw,
        winner: isDraw ? null : tiers[0][0].key,
    };
};

// Whether "everyone else joint 2nd" would change anything: one winner and an order after.
export const canJoint = (tiers) => tiers.length > 2 && tiers[0].length === 1;

// One game of a best-of match: 'a' (first seat), 'b' or 'draw'.
export const gameResult = (session, result) =>
    result.draw ? 'draw' : result.winner === session.seats[0].key ? 'a' : 'b';

export const matchState = (session, games = session.games) => {
    const { wins, finished } = matchScore(games, session.bestOf);
    return { wins, finished, games };
};

// Records one game of a match and sets up the next: life starts over, players and decks stay.
export const endMatchGame = (session, result) =>
    touch(session, {
        games: [...session.games, gameResult(session, result)],
        lastOut: null,
        history: [],
        seats: session.seats.map((seat) => ({
            ...seat,
            life: seat.start,
            out: null,
            touched: false,
        })),
    });

export const unnamedSeats = (session) => session.seats.filter((seat) => !seat.player);

const hasMeta = (meta) => Object.keys(meta || {}).length > 0;

// What the result sheets need: players in seat order, places by player id, and the decks
// picked at the table. Best-of matches send the games instead of places.
export const prefillOf = (session, result, { games, matchEnded = false } = {}) => {
    const players = session.seats.map((seat) => seat.player);
    const withMeta = session.seats.filter((seat) => hasMeta(seat.meta));
    const participantMeta = Object.fromEntries(withMeta.map((seat) => [seat.player.id, seat.meta]));
    // Details carried from a player's last game stay marked, so a deck change is noticed.
    const prefilled = Object.fromEntries(
        withMeta.filter((seat) => seat.carried).map((seat) => [seat.player.id, true])
    );
    const base = { players, participantMeta, prefilled, bestOf: session.bestOf };
    if (games) {
        return { ...base, games, matchEnded };
    }
    const placements = Object.fromEntries(
        session.seats.map((seat) => [seat.player.id, result.placements[seat.key]])
    );
    const places = Object.values(placements);
    const count = (value) => places.filter((place) => place === value).length;
    // One winner and everyone else 2nd is the "winner only" view; other shared places need
    // the place dropdowns.
    const winnerOnly = places.length > 2 && count(1) === 1 && count(2) === places.length - 1;
    const shared = places.some((place) => count(place) > 1);
    return {
        ...base,
        placements,
        draw: result.draw,
        placeMode: winnerOnly ? 'winner' : shared ? 'select' : 'tap',
    };
};

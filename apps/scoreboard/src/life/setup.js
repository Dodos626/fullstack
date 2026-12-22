import { api } from '../api/client';

// Shapes the life counter plays: two players or a free-for-all pod.
const COUNTER_SHAPES = ['1v1', 'ffa'];

// Rules a counter game follows on a leaderboard, or null when the format has no life counter
// (board games, Two-Headed Giant) or records a shape it can't play (teams, co-op).
// `table` is a tournament table: its shape and players are fixed, its best of comes from
// the tournament.
export const lifeSetup = (leaderboard, format, { table, bestOf: tableBestOf } = {}) => {
    if (!leaderboard || !format?.life) {
        return null;
    }
    const shape = table
        ? table.shape
        : leaderboard.shapes?.includes(leaderboard.defaultShape)
          ? leaderboard.defaultShape
          : leaderboard.shapes?.[0] || format.defaultShape;
    if (!COUNTER_SHAPES.includes(shape)) {
        return null;
    }
    const limits = format.players?.[shape];
    const bestOf =
        shape === '1v1' && format.bestOf
            ? Number(
                  table ? (tableBestOf ?? 1) : (leaderboard.pointsConfig?.bestOf ?? format.bestOf)
              ) || 1
            : 1;
    return {
        life: format.life,
        shape,
        bestOf,
        minSeats: shape === '1v1' ? 2 : (limits?.min ?? 2),
        maxSeats: shape === '1v1' ? 2 : Math.min(12, limits?.max ?? 12),
    };
};

// A Flesh and Blood hero's starting life, from the hero search. Null when unknown.
export const heroHealth = async (name, format) => {
    if (!name) {
        return null;
    }
    try {
        const heroes = await api.get('/scoreboard/cards/fab/heroes', { q: name, format });
        const hero = heroes.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
        return Number.isInteger(hero?.health) ? hero.health : null;
    } catch {
        return null;
    }
};

// Tournament table seats in play order: 1v1 keeps the pairing order, pods go by seat.
export const tableSeats = (game) =>
    game.shape === '1v1'
        ? game.participants
        : [...game.participants].sort((a, b) => (a.meta?.seat ?? 99) - (b.meta?.seat ?? 99));

// Deck details from a table, without the seat number the pairing set.
export const tableMeta = (entry) =>
    Object.fromEntries(Object.entries(entry.meta || {}).filter(([key]) => key !== 'seat'));

const { HttpError } = require('../scoreboard.errors');
const fabHeroes = require('../games/catalog/fab-heroes');

// Card lookups used by the game entry form. Magic data comes from Scryfall
// (https://scryfall.com/docs/api): free, no key, asks for <10 requests/second
// and a descriptive User-Agent. Results are cached in memory for a day.
const SCRYFALL = 'https://api.scryfall.com';
const HEADERS = {
    'User-Agent': 'LesxiScoreboard/1.0 (scoreboard.chlktheo.com)',
    Accept: 'application/json',
};
const TTL = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 2000;
const cache = new Map();

const remember = async (key, load) => {
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) {
        return hit.value;
    }

    const value = await load();
    if (cache.size >= MAX_ENTRIES) {
        cache.delete(cache.keys().next().value);
    }
    cache.set(key, { value, expires: Date.now() + TTL });
    return value;
};

let lastRequest = 0;

const scryfall = async (path) => {
    // Keep well under Scryfall's rate limit even when several people type at once.
    const wait = Math.max(0, lastRequest + 120 - Date.now());
    lastRequest = Date.now() + wait;
    if (wait) {
        await new Promise((resolve) => setTimeout(resolve, wait));
    }

    let response;
    try {
        response = await fetch(`${SCRYFALL}${path}`, {
            headers: HEADERS,
            signal: AbortSignal.timeout(8000),
        });
    } catch {
        throw new HttpError(503, 'Card search is unavailable right now');
    }

    if (response.status === 404) {
        return null;
    }
    if (!response.ok) {
        throw new HttpError(503, 'Card search is unavailable right now');
    }
    return response.json();
};

const imageOf = (card, size = 'art_crop') =>
    card.image_uris?.[size] || card.card_faces?.[0]?.image_uris?.[size] || null;

const serializeMtgCard = (card) => ({
    name: card.name,
    scryfallId: card.id,
    typeLine: card.type_line,
    colorIdentity: card.color_identity?.length ? card.color_identity : ['C'],
    image: imageOf(card, 'art_crop'),
    cardImage: imageOf(card, 'normal'),
    url: card.scryfall_uri,
    canBeCommander:
        /legendary/i.test(card.type_line || '') ||
        /can be your commander/i.test(card.oracle_text || ''),
    partner: /\bpartner\b|friends forever|choose a background|doctor's companion/i.test(
        `${card.keywords?.join(' ') || ''} ${card.oracle_text || ''}`
    ),
});

// Commander-legal candidates (legendary creatures, planeswalkers that say so, backgrounds).
const searchCommanders = async (term) => {
    const q = term.trim();
    if (q.length < 2) {
        return [];
    }

    return remember(`commander:${q.toLowerCase()}`, async () => {
        const query = `${q} is:commander legal:commander`;
        const data = await scryfall(
            `/cards/search?order=edhrec&unique=cards&q=${encodeURIComponent(query)}`
        );
        return (data?.data || []).slice(0, 12).map(serializeMtgCard);
    });
};

const searchMtgCards = async (term) => {
    const q = term.trim();
    if (q.length < 2) {
        return [];
    }

    return remember(`card:${q.toLowerCase()}`, async () => {
        const data = await scryfall(
            `/cards/search?order=name&unique=cards&q=${encodeURIComponent(q)}`
        );
        return (data?.data || []).slice(0, 12).map(serializeMtgCard);
    });
};

// Looks up one card by exact (or close) name, for showing art next to saved values.
const getMtgCard = async (name) => {
    const q = name.trim();
    if (!q) {
        return null;
    }

    return remember(`named:${q.toLowerCase()}`, async () => {
        const card = await scryfall(`/cards/named?fuzzy=${encodeURIComponent(q)}`);
        return card ? serializeMtgCard(card) : null;
    });
};

const searchFabHeroes = (term = '', format) => {
    const q = term.trim().toLowerCase();
    return fabHeroes
        .filter((hero) => (format === 'blitz' ? hero.blitz : format === 'cc' ? hero.cc : true))
        .filter(
            (hero) =>
                !q ||
                hero.name.toLowerCase().includes(q) ||
                hero.classes.some((entry) => entry.toLowerCase().startsWith(q))
        )
        .slice(0, 30);
};

module.exports = { searchCommanders, searchMtgCards, getMtgCard, searchFabHeroes };

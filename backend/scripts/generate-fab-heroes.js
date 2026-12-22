const fs = require('node:fs/promises');
const path = require('node:path');
const prettier = require('prettier');

const SOURCE_URL =
    'https://raw.githubusercontent.com/the-fab-cube/flesh-and-blood-cards/refs/heads/develop/json/english/card.json';
const OUTPUT_FILE = path.join(__dirname, '../modules/scoreboard/games/catalog/fab-heroes.js');

const CLASSES = [
    'Adjudicator',
    'Assassin',
    'Bard',
    'Brute',
    'Generic',
    'Guardian',
    'Illusionist',
    'Mechanologist',
    'Merchant',
    'Necromancer',
    'Ninja',
    'Pirate',
    'Ranger',
    'Runeblade',
    'Shapeshifter',
    'Thief',
    'Warrior',
    'Wizard',
];
const TALENTS = [
    'Chaos',
    'Draconic',
    'Earth',
    'Elemental',
    'Ice',
    'Light',
    'Lightning',
    'Mystic',
    'Revered',
    'Reviled',
    'Royal',
    'Shadow',
];

const toHero = (card) => ({
    name: card.name,
    young: card.types.includes('Young'),
    classes: card.types.filter((type) => CLASSES.includes(type)),
    talents: card.types.filter((type) => TALENTS.includes(type)),
    cc: card.cc_legal === true,
    blitz: card.blitz_legal === true,
    livingLegend: Boolean(card.cc_living_legend || card.blitz_living_legend),
    // Starting life, for the life counter.
    health: Number(card.health),
});

const buildHeroes = (cards) => {
    const byName = new Map();
    cards
        .filter(
            (card) =>
                Array.isArray(card.types) &&
                card.types.includes('Hero') &&
                !card.types.includes('Token') &&
                !card.types.includes('Demi-Hero') &&
                card.health
        )
        .forEach((card) => {
            if (!byName.has(card.name)) byName.set(card.name, toHero(card));
        });
    return [...byName.values()].sort((left, right) => left.name.localeCompare(right.name, 'en'));
};

const main = async () => {
    const response = await fetch(SOURCE_URL);
    if (!response.ok) throw new Error(`Failed to download ${SOURCE_URL}: ${response.status}`);
    const heroes = buildHeroes(await response.json());

    const date = new Date().toISOString().slice(0, 10);
    const source = [
        `// Flesh and Blood heroes, generated from the-fab-cube/flesh-and-blood-cards (MIT) on ${date}.`,
        '// Regenerate with the script described in apps/scoreboard/ROADMAP.md when new sets release.',
        'module.exports = [',
        ...heroes.map((hero) => {
            const fields = Object.entries(hero).map(
                ([key, value]) => `${key}: ${JSON.stringify(value)}`
            );
            return `{ ${fields.join(', ')} },`;
        }),
        '];',
        '',
    ].join('\n');
    const options = (await prettier.resolveConfig(OUTPUT_FILE)) || {};
    const formatted = await prettier.format(source, { ...options, filepath: OUTPUT_FILE });

    await fs.mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
    await fs.writeFile(OUTPUT_FILE, formatted);

    const count = (predicate) => heroes.filter(predicate).length;
    console.log(
        `Wrote ${heroes.length} heroes to ${OUTPUT_FILE} ` +
            `(cc: ${count((hero) => hero.cc)}, blitz: ${count((hero) => hero.blitz)}, ` +
            `young: ${count((hero) => hero.young)}, living legend: ${count((hero) => hero.livingLegend)})`
    );
};

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});

const { z } = require('zod');

// Field descriptors are shared with the frontend, which renders inputs generically from them.
// Supported types: text, number, select, multiselect, card, flag.
//   card        - text with a search-as-you-type picker; `lookup` names the source
//                 ('mtg-commander', 'fab-hero', 'boardgame'); stored as the plain name
//   flag        - a yes/no toggle, stored as `true` only when set
// Optional flags:
//   formats     - only applies to these leaderboard formats
//   suggest     - frontend offers previously used values
//   stats       - aggregate wins/games per value on leaderboard and player pages
//   filterable  - standings and history can be filtered by this value (game fields only)
//   required    - must be present on completed games
//   dependsOn   - the frontend derives suggestions from another field (board game factions)
//   display     - 'dropdown' renders a select as a dropdown instead of chips (long lists)
//   filterBy    - options carry an `expansion`; only base options and those whose expansion
//                 is chosen in this game-level multiselect are offered
//   shapes      - the frontend only shows the field for these game shapes
//   exclusive   - flag held by at most one participant per game (Catan's Longest Road)

const fieldSchema = (field) => {
    switch (field.type) {
        case 'number':
            return z.coerce
                .number()
                .int()
                .min(field.min ?? -1_000_000)
                .max(field.max ?? 1_000_000);
        case 'select':
            return z.enum(field.options.map((option) => option.value));
        case 'multiselect':
            return z
                .array(z.enum(field.options.map((option) => option.value)))
                .max(field.options.length)
                .transform((values) => [...new Set(values)]);
        case 'flag':
            return z.boolean().transform((value) => value || undefined);
        case 'card':
            return z
                .string()
                .trim()
                .max(field.maxLength ?? 160);
        case 'text':
        default:
            return z
                .string()
                .trim()
                .max(field.maxLength ?? 120);
    }
};

const isEmpty = (value) =>
    value === undefined ||
    value === null ||
    value === '' ||
    (Array.isArray(value) && value.length === 0);

const fieldsForFormat = (fields, format) =>
    fields.filter((field) => !field.formats || field.formats.includes(format));

// Options of a `filterBy` field that the chosen expansions allow.
const allowedOptions = (field, context = {}) => {
    if (!field.filterBy) {
        return field.options;
    }
    const chosen = Array.isArray(context[field.filterBy]) ? context[field.filterBy] : [];
    return field.options.filter(
        (option) =>
            !option.expansion || option.expansion === 'base' || chosen.includes(option.expansion)
    );
};

// `context` is the game-level meta, used by `filterBy` fields.
const parseMeta = (fields, format, input = {}, { requireValues = false, context } = {}) => {
    const meta = {};
    const errors = [];

    for (const field of fieldsForFormat(fields, format)) {
        const raw = input?.[field.key];

        if (isEmpty(raw)) {
            if (requireValues && field.required) {
                errors.push(`${field.key} is required`);
            }
            continue;
        }

        const parsed = fieldSchema(field).safeParse(raw);

        if (!parsed.success) {
            errors.push(`${field.key} is invalid`);
            continue;
        }

        if (
            field.filterBy &&
            context &&
            !allowedOptions(field, context).some((option) => option.value === parsed.data)
        ) {
            errors.push(`${field.key} needs an expansion that is not selected`);
            continue;
        }

        if (!isEmpty(parsed.data)) {
            meta[field.key] = parsed.data;
        }
    }

    return { meta, errors };
};

// Exclusive flags (Longest Road, Largest Army) can be held by one participant at most.
const exclusiveErrors = (fields, format, participantMetas) =>
    fieldsForFormat(fields, format)
        .filter((field) => field.type === 'flag' && field.exclusive)
        .filter((field) => participantMetas.filter((meta) => meta?.[field.key]).length > 1)
        .map((field) => `Only one player can hold ${field.label?.en || field.key}`);

module.exports = { parseMeta, fieldsForFormat, allowedOptions, exclusiveErrors };

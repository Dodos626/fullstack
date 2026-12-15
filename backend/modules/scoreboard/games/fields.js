const { z } = require('zod');

// Field descriptors are shared with the frontend, which renders inputs generically from them.
// Supported types: text, number, select, multiselect, card.
//   card        - text with a search-as-you-type picker; `lookup` names the source
//                 ('mtg-commander', 'fab-hero', 'boardgame'); stored as the plain name
// Optional flags:
//   formats     - only applies to these leaderboard formats
//   suggest     - frontend offers previously used values
//   stats       - aggregate wins/games per value on leaderboard and player pages
//   filterable  - standings and history can be filtered by this value (game fields only)
//   required    - must be present on completed games
//   dependsOn   - the frontend derives suggestions from another field (board game factions)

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

const parseMeta = (fields, format, input = {}, { requireValues = false } = {}) => {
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

        if (!isEmpty(parsed.data)) {
            meta[field.key] = parsed.data;
        }
    }

    return { meta, errors };
};

module.exports = { parseMeta, fieldsForFormat };

import { useId } from 'react';
import { Chip, Field, Input, ManaSymbol, Select } from '../components/ui';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { CardPicker } from './CardPicker';

const MANA_ORDER = ['W', 'U', 'B', 'R', 'G', 'C'];

// Finds the catalog entry for a board game title (case-insensitive, aliases too).
export const findCatalogGame = (catalog, title) => {
    const q = String(title || '').toLowerCase();
    return q
        ? catalog?.find(
              (game) =>
                  game.name.toLowerCase() === q ||
                  game.aliases?.some((alias) => alias.toLowerCase() === q)
          ) || null
        : null;
};

// Options of a field limited by the chosen expansions (mirrors the backend `allowedOptions`).
export const allowedOptions = (field, context = {}) => {
    if (!field.filterBy) {
        return field.options;
    }
    const chosen = Array.isArray(context?.[field.filterBy]) ? context[field.filterBy] : [];
    return field.options.filter(
        (option) =>
            !option.expansion || option.expansion === 'base' || chosen.includes(option.expansion)
    );
};

// Renders inputs generically from backend field descriptors.
// `context` carries the game-level meta so dependent fields (board game factions)
// can adapt, and `format` scopes card searches (e.g. Blitz heroes).
export const MetaFields = ({
    fields,
    value = {},
    onChange,
    suggestions = {},
    compact,
    format,
    context,
}) => {
    const { label } = useI18n();
    const { getGame } = useGames();
    const baseId = useId();
    const catalogGame = findCatalogGame(getGame('boardgame')?.catalog, context?.title);

    const set = (key, next) => {
        const copy = { ...value };
        if (next === '' || next === undefined || (Array.isArray(next) && next.length === 0)) {
            delete copy[key];
        } else {
            copy[key] = next;
        }
        onChange(copy);
    };

    return fields.map((field) => {
        const current = value[field.key];
        const listId = `${baseId}-${field.key}`;

        if (field.type === 'card') {
            const picker = (
                <CardPicker
                    field={field}
                    value={current}
                    format={format}
                    compact={compact}
                    suggestions={suggestions[field.key]}
                    onChange={(next, detail) => {
                        const copy = { ...value };
                        if (next) {
                            copy[field.key] = next;
                        } else {
                            delete copy[field.key];
                        }
                        // A picked commander fills in the deck colours (merged with a partner).
                        if (
                            detail?.colorIdentity &&
                            fields.some((entry) => entry.key === 'colors')
                        ) {
                            const merged = new Set([
                                ...(field.key === 'partner' ? copy.colors || [] : []),
                                ...detail.colorIdentity,
                            ]);
                            if (merged.size > 1) {
                                merged.delete('C');
                            }
                            copy.colors = MANA_ORDER.filter((code) => merged.has(code));
                        }
                        onChange(copy);
                    }}
                />
            );
            return compact ? (
                <div key={field.key}>{picker}</div>
            ) : (
                <div key={field.key} className="stack" style={{ gap: 6 }}>
                    <span className="small" style={{ fontWeight: 600 }}>
                        {label(field.label)}
                    </span>
                    {picker}
                </div>
            );
        }

        // Board game factions: label and choices come from the selected title.
        const dependent = field.dependsOn === 'title' ? catalogGame : null;
        const fieldLabel = dependent?.factionLabel
            ? label(dependent.factionLabel)
            : label(field.label);
        const fieldSuggestions = dependent?.factions?.length
            ? [
                  ...dependent.factions,
                  ...(suggestions[field.key] || []).filter(
                      (entry) => !dependent.factions.includes(entry)
                  ),
              ]
            : suggestions[field.key];

        if (
            field.dependsOn === 'title' &&
            catalogGame &&
            !catalogGame.factions?.length &&
            !current
        ) {
            return null;
        }

        // Yes/no fields render together as one row of toggle chips, at the first flag.
        if (field.type === 'flag') {
            const flags = fields.filter((entry) => entry.type === 'flag');
            if (flags[0] !== field) {
                return null;
            }
            return (
                <div key={field.key} className="row-wrap">
                    {flags.map((flag) => (
                        <Chip
                            key={flag.key}
                            active={Boolean(value[flag.key])}
                            aria-pressed={Boolean(value[flag.key])}
                            onClick={() => set(flag.key, value[flag.key] ? undefined : true)}
                        >
                            {label(flag.label)}
                        </Chip>
                    ))}
                </div>
            );
        }

        if (field.type === 'select' && field.display === 'dropdown') {
            const options = allowedOptions(field, context);
            const select = (
                <Select
                    value={current ?? ''}
                    aria-label={label(field.label)}
                    onChange={(event) => set(field.key, event.target.value)}
                >
                    <option value="">{compact ? `${label(field.label)}…` : '—'}</option>
                    {options.map((option) => (
                        <option key={option.value} value={option.value}>
                            {label(option.label)}
                        </option>
                    ))}
                    {current && !options.some((option) => option.value === current) && (
                        <option value={current}>{current}</option>
                    )}
                </Select>
            );
            return compact ? (
                <div key={field.key}>{select}</div>
            ) : (
                <Field key={field.key} label={label(field.label)}>
                    {select}
                </Field>
            );
        }

        if (field.type === 'multiselect' || field.type === 'select') {
            const selected = Array.isArray(current) ? current : current ? [current] : [];
            const toggle = (option) => {
                if (field.type === 'select') {
                    set(field.key, current === option ? undefined : option);
                    return;
                }
                set(
                    field.key,
                    selected.includes(option)
                        ? selected.filter((entry) => entry !== option)
                        : [...selected, option]
                );
            };

            return (
                <div key={field.key} className="stack" style={{ gap: 6 }}>
                    {!compact && (
                        <span className="small" style={{ fontWeight: 600 }}>
                            {label(field.label)}
                        </span>
                    )}
                    <div className="row-wrap" role="group" aria-label={label(field.label)}>
                        {field.options.map((option) => (
                            <Chip
                                key={option.value}
                                active={selected.includes(option.value)}
                                onClick={() => toggle(option.value)}
                                aria-pressed={selected.includes(option.value)}
                            >
                                {field.key === 'colors' && (
                                    <ManaSymbol code={option.value} size={18} />
                                )}
                                {field.key === 'colors' ? (
                                    <span className="small">{label(option.label)}</span>
                                ) : (
                                    label(option.label)
                                )}
                            </Chip>
                        ))}
                    </div>
                </div>
            );
        }

        const input = (
            <>
                <Input
                    type={field.type === 'number' ? 'number' : 'text'}
                    inputMode={field.type === 'number' ? 'numeric' : undefined}
                    min={field.min}
                    max={field.max}
                    value={current ?? ''}
                    placeholder={compact ? fieldLabel : undefined}
                    aria-label={fieldLabel}
                    list={field.suggest ? listId : undefined}
                    onChange={(event) =>
                        set(
                            field.key,
                            field.type === 'number' && event.target.value !== ''
                                ? Number(event.target.value)
                                : event.target.value
                        )
                    }
                />
                {field.suggest && fieldSuggestions?.length > 0 && (
                    <datalist id={listId}>
                        {fieldSuggestions.map((entry) => (
                            <option key={entry} value={entry} />
                        ))}
                    </datalist>
                )}
            </>
        );

        return compact ? (
            <div key={field.key}>{input}</div>
        ) : (
            <Field key={field.key} label={fieldLabel}>
                {input}
            </Field>
        );
    });
};

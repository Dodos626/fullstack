import { Mana } from './ui';
import { useI18n } from '../i18n/I18nContext';

// Displays a meta field value using its descriptor (select labels, mana pips, plain text).
export const MetaValue = ({ field, value }) => {
    const { label } = useI18n();

    if (value === undefined || value === null || value === '') {
        return null;
    }

    if (field?.key === 'colors' && Array.isArray(value)) {
        return <Mana colors={value} />;
    }

    if (field?.options) {
        const values = Array.isArray(value) ? value : [value];
        return values
            .map(
                (entry) =>
                    label(field.options.find((option) => option.value === entry)?.label) || entry
            )
            .join(', ');
    }

    return Array.isArray(value) ? value.join(', ') : String(value);
};

// Returns a short text summary of a participant's or game's meta for compact rows.
export const metaSummary = (fields, meta, label) =>
    fields
        .filter((field) => field.key !== 'colors' && meta?.[field.key] !== undefined)
        .map((field) =>
            // Brackets read better as "B3" in compact rows.
            field.key === 'bracket'
                ? { ...field, options: undefined, type: 'text', value: `B${meta.bracket}` }
                : field
        )
        .map((field) => {
            const value = field.value ?? meta[field.key];
            if (field.options) {
                const values = Array.isArray(value) ? value : [value];
                return values
                    .map(
                        (entry) =>
                            label(field.options.find((option) => option.value === entry)?.label) ||
                            entry
                    )
                    .join(', ');
            }
            return field.type === 'number' ? `${label(field.label)}: ${value}` : String(value);
        })
        .join(' · ');

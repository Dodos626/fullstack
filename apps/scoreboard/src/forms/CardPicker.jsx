import { useEffect, useId, useMemo, useState } from 'react';
import styles from './CardPicker.module.css';
import { Input } from '../components/ui';
import { Icon } from '../components/Icon';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { manaColor } from '../games/presentation';

const normalize = (value) =>
    String(value || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '');

// Where each lookup gets its options. Remote sources are searched on the backend;
// the board game catalog ships with /scoreboard/meta and is filtered locally.
const useOptions = (lookup, term, { format, catalog, suggestions }) => {
    const [remote, setRemote] = useState({ key: '', items: [] });
    const remoteUrl =
        lookup === 'mtg-commander'
            ? '/scoreboard/cards/mtg/commanders'
            : lookup === 'fab-hero'
              ? '/scoreboard/cards/fab/heroes'
              : null;
    const key = `${lookup}|${term}|${format || ''}`;
    const minLength = lookup === 'fab-hero' ? 0 : 2;

    useEffect(() => {
        if (!remoteUrl || term.length < minLength) {
            return undefined;
        }
        let cancelled = false;
        const timer = setTimeout(
            () => {
                api.get(remoteUrl, { q: term, format })
                    .then((items) => !cancelled && setRemote({ key, items }))
                    .catch(() => !cancelled && setRemote({ key, items: [] }));
            },
            lookup === 'fab-hero' ? 120 : 300
        );
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [remoteUrl, term, format, key, lookup, minLength]);

    return useMemo(() => {
        const used = (suggestions || []).filter(
            (value) => !term || normalize(value).includes(normalize(term))
        );

        if (lookup === 'boardgame') {
            const q = normalize(term);
            const matches = (catalog || []).filter(
                (game) =>
                    !q ||
                    normalize(game.name).includes(q) ||
                    game.aliases?.some((alias) => normalize(alias).includes(q))
            );
            const usedSet = new Set(used.map(normalize));
            return [
                ...used.map((name) => ({
                    name,
                    detail: catalog?.find((game) => normalize(game.name) === normalize(name)),
                    recent: true,
                })),
                ...matches
                    .filter((game) => !usedSet.has(normalize(game.name)))
                    .map((game) => ({ name: game.name, detail: game })),
            ].slice(0, 12);
        }

        const items = remote.key === key ? remote.items : [];
        const names = new Set(items.map((item) => normalize(item.name)));
        return [
            ...used
                .filter((name) => !names.has(normalize(name)))
                .slice(0, 4)
                .map((name) => ({ name, recent: true })),
            ...items.map((item) => ({ name: item.name, detail: item })),
        ].slice(0, 12);
    }, [lookup, term, catalog, suggestions, remote, key]);
};

const Subtitle = ({ lookup, option }) => {
    const { t } = useI18n();
    const detail = option.detail;

    if (option.recent && !detail) {
        return <span className={styles.sub}>{t('cards.usedBefore')}</span>;
    }
    if (lookup === 'mtg-commander' && detail) {
        return (
            <span className={styles.sub}>
                <span className={styles.pips} aria-hidden="true">
                    {detail.colorIdentity.map((code) => (
                        <span key={code} style={{ background: manaColor(code) }} />
                    ))}
                </span>
                {detail.typeLine}
            </span>
        );
    }
    if (lookup === 'fab-hero' && detail) {
        return (
            <span className={styles.sub}>
                {[...detail.classes, ...detail.talents].join(' · ')}
                {detail.young ? ` · ${t('cards.young')}` : ''}
                {detail.livingLegend ? ` · ${t('cards.livingLegend')}` : ''}
            </span>
        );
    }
    if (lookup === 'boardgame' && detail) {
        return (
            <span className={styles.sub}>
                {t('cards.playersRange', { min: detail.minPlayers, max: detail.maxPlayers })}
                {detail.minutes ? ` · ~${detail.minutes}′` : ''}
                {option.recent ? ` · ${t('cards.usedBefore')}` : ''}
            </span>
        );
    }
    return null;
};

// Search-as-you-type input for card-backed fields (commanders, heroes, board games).
// Free text is always accepted, so unknown or brand-new names still work.
export const CardPicker = ({ field, value, onChange, format, suggestions, compact }) => {
    const { t, label } = useI18n();
    const { getGame } = useGames();
    const [open, setOpen] = useState(false);
    const [term, setTerm] = useState('');
    const listId = useId();
    const catalog = field.lookup === 'boardgame' ? getGame('boardgame')?.catalog : null;
    const options = useOptions(field.lookup, open ? term : '', { format, catalog, suggestions });
    const showList = open && (options.length > 0 || term.length >= 2);
    const artFor = (option) => option.detail?.image;

    const choose = (name, detail) => {
        onChange(name, detail);
        setOpen(false);
        setTerm('');
    };

    return (
        <div className={styles.picker}>
            <div className={styles.inputWrap}>
                <Icon name="search" size={18} className={styles.searchIcon} />
                <Input
                    className={styles.input}
                    value={open ? term : value || ''}
                    placeholder={
                        compact
                            ? label(field.label)
                            : value || t(`cards.placeholder.${field.lookup}`)
                    }
                    aria-label={label(field.label)}
                    aria-expanded={showList}
                    aria-controls={listId}
                    role="combobox"
                    autoComplete="off"
                    autoCapitalize="none"
                    onFocus={() => {
                        setOpen(true);
                        setTerm('');
                    }}
                    onBlur={() =>
                        // Let a tap on an option land before closing.
                        setTimeout(() => {
                            setOpen(false);
                        }, 150)
                    }
                    onChange={(event) => setTerm(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            event.preventDefault();
                            if (options[0] && term) {
                                choose(options[0].name, options[0].detail);
                            } else if (term.trim()) {
                                choose(term.trim());
                            }
                        }
                        if (event.key === 'Escape') {
                            setOpen(false);
                        }
                    }}
                />
                {value && !open && (
                    <button
                        type="button"
                        className={styles.clear}
                        onClick={() => onChange('')}
                        aria-label={t('common.remove')}
                    >
                        <Icon name="x" size={16} />
                    </button>
                )}
            </div>
            {showList && (
                <ul id={listId} className={styles.list} role="listbox">
                    {options.map((option) => (
                        <li key={option.name} role="option" aria-selected={option.name === value}>
                            <button
                                type="button"
                                className={styles.option}
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => choose(option.name, option.detail)}
                            >
                                {artFor(option) ? (
                                    <img src={artFor(option)} alt="" className={styles.art} />
                                ) : (
                                    <span className={styles.artEmpty} aria-hidden="true">
                                        <Icon
                                            name={option.recent ? 'timer' : 'sparkles'}
                                            size={16}
                                        />
                                    </span>
                                )}
                                <span className={styles.text}>
                                    <strong>{option.name}</strong>
                                    <Subtitle lookup={field.lookup} option={option} />
                                </span>
                            </button>
                        </li>
                    ))}
                    {term.trim().length >= 2 &&
                        !options.some((option) => normalize(option.name) === normalize(term)) && (
                            <li>
                                <button
                                    type="button"
                                    className={styles.option}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => choose(term.trim())}
                                >
                                    <span className={styles.artEmpty} aria-hidden="true">
                                        <Icon name="plus" size={16} />
                                    </span>
                                    <span className={styles.text}>
                                        <strong>
                                            {t('cards.useTyped', { value: term.trim() })}
                                        </strong>
                                    </span>
                                </button>
                            </li>
                        )}
                </ul>
            )}
        </div>
    );
};

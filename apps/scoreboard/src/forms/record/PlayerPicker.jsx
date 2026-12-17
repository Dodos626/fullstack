import { useState } from 'react';
import styles from '../RecordGameSheet.module.css';
import { Button, Chip, ErrorBox, Input } from '../../components/ui';
import { api } from '../../api/client';
import { useI18n } from '../../i18n/I18nContext';
import { useApi } from '../../hooks/useApi';
import { useSubmit } from '../useSubmit';
import { Icon } from '../../components/Icon';
import { normalize, usernameFor } from '../names';
import { nameOf } from './helpers';

// A wrap of player chips: "+ name" to add, or the selected lineup with "name ×" to remove.
const PlayerChips = ({ players, selected, onPick, className = 'row-wrap', style, children }) => {
    const { t } = useI18n();
    return (
        <div className={className} style={style}>
            {players.map((player) => (
                <Chip
                    key={player.id}
                    active={selected}
                    onClick={() => onPick(player)}
                    aria-label={selected ? `${t('common.remove')} ${nameOf(player)}` : undefined}
                >
                    {!selected && <Icon name="plus" size={16} />}
                    {nameOf(player)}
                    {selected && <Icon name="x" size={16} />}
                </Chip>
            ))}
            {children}
        </div>
    );
};

// Adds a first-time player straight from the record sheet, with just a name.
const GuestForm = ({ initialName = '', onCreated, onCancel }) => {
    const { t } = useI18n();
    const [first, ...rest] = initialName.trim().split(/\s+/);
    const [firstName, setFirstName] = useState(first || '');
    const [lastName, setLastName] = useState(rest.join(' '));
    const { busy, error, run } = useSubmit(async () => {
        const base = usernameFor(firstName.trim(), lastName.trim(), 36) || 'player';
        for (let attempt = 0; attempt < 5; attempt += 1) {
            const username = attempt ? `${base}${attempt + 1}` : base;
            try {
                const player = await api.post('/scoreboard/players', {
                    firstName: firstName.trim(),
                    lastName: lastName.trim(),
                    username,
                });
                onCreated(player);
                return;
            } catch (caught) {
                if (caught.status !== 409) {
                    throw caught;
                }
            }
        }
        throw new Error(t('common.error'));
    });

    return (
        <form
            className={styles.guest}
            onSubmit={(event) => {
                event.preventDefault();
                if (firstName.trim()) {
                    run();
                }
            }}
        >
            <span className="small muted">{t('quick.guestHint')}</span>
            <ErrorBox error={error} />
            <div className={styles.twoCol}>
                <Input
                    value={firstName}
                    onChange={(event) => setFirstName(event.target.value)}
                    placeholder={t('quick.guestFirst')}
                    aria-label={t('quick.guestFirst')}
                    autoFocus
                    required
                    maxLength={60}
                />
                <Input
                    value={lastName}
                    onChange={(event) => setLastName(event.target.value)}
                    placeholder={t('quick.guestLast')}
                    aria-label={t('quick.guestLast')}
                    maxLength={60}
                />
            </div>
            <div className="row">
                <Button size="small" onClick={onCancel}>
                    {t('common.cancel')}
                </Button>
                <Button size="small" variant="primary" type="submit" disabled={busy}>
                    <Icon name="userPlus" size={18} />
                    {t('quick.guestAdd')}
                </Button>
            </div>
        </form>
    );
};

// Players step: the chosen lineup, last pod, search, quick groups, everyone and new guests.
// `limit` ({ min, max }) shows how many the game needs.
export const PlayerPicker = ({ players, placePlayers, recent, onToggle, onLineup, limit }) => {
    const { t } = useI18n();
    const [guest, setGuest] = useState(null);
    const [query, setQuery] = useState('');
    const clubPlayers = useApi(placePlayers ? null : '/scoreboard/players');
    const term = normalize(query.trim());
    const remote = useApi(placePlayers && term.length >= 2 ? '/scoreboard/players' : null, {
        q: query.trim(),
    });

    const toggle = (player) => {
        setQuery('');
        onToggle(player);
    };
    const selectedIds = new Set(players.map((player) => player.id));
    const lastLineup = recent?.lineups?.[0];
    const known = placePlayers || clubPlayers.data || [];
    const pool = [
        ...known,
        ...players.filter((player) => !known.some((entry) => entry.id === player.id)),
    ];
    const free = (list = []) => list.filter((player) => !selectedIds.has(player.id));
    const matches = (player) =>
        [player.displayName, player.firstName, player.lastName, player.username].some((value) =>
            normalize(value).includes(term)
        );
    // Typing filters the full list right away; remote search only adds players
    // outside a tournament's entrant list.
    const searchResults = term
        ? [
              ...free(pool).filter(matches),
              ...free(remote.data || []).filter(
                  (player) => !pool.some((entry) => entry.id === player.id)
              ),
          ].slice(0, 16)
        : [];
    // Quick groups first: today's players, then regulars on this leaderboard, then everyone.
    const todayIds = new Set((recent?.today || []).map((player) => player.id));
    const groups = placePlayers
        ? [{ id: 'everyone', players: free(pool) }]
        : [
              { id: 'today', players: free(recent?.today) },
              {
                  id: 'regulars',
                  players: free(recent?.frequent).filter((player) => !todayIds.has(player.id)),
              },
          ].filter((group) => group.players.length);
    const shownIds = new Set(groups.flatMap((group) => group.players.map((player) => player.id)));
    const rest = free(pool).filter((player) => !shownIds.has(player.id));

    return (
        <div className="stack">
            <span className="small muted">
                {limit?.max === limit?.min
                    ? t('quick.needExactly', { n: limit.min, count: players.length })
                    : limit?.max
                      ? t('quick.needBetween', {
                            min: limit.min,
                            max: limit.max,
                            count: players.length,
                        })
                      : t('quick.needAtLeast', { n: limit?.min ?? 2, count: players.length })}
            </span>
            {players.length > 0 && (
                <PlayerChips
                    selected
                    players={players}
                    onPick={toggle}
                    className={styles.selectedBar}
                />
            )}
            {lastLineup && players.length === 0 && (
                <button
                    type="button"
                    className={styles.lineupButton}
                    onClick={() => onLineup(lastLineup)}
                >
                    <Icon name="repeat" size={20} />
                    <span className="grow">
                        <strong>{t('quick.lastPod')}</strong>
                        <span className="small muted ellipsis" style={{ display: 'block' }}>
                            {lastLineup.players
                                .map((player) => player.firstName || player.displayName)
                                .join(', ')}
                        </span>
                    </span>
                </button>
            )}
            <div className={styles.searchWrap}>
                <Icon name="search" size={18} className={styles.searchIcon} />
                <Input
                    type="search"
                    className={styles.searchInput}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t('common.searchPlayers')}
                    aria-label={t('common.searchPlayers')}
                    autoCapitalize="none"
                    autoCorrect="off"
                    enterKeyHint="done"
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            event.preventDefault();
                            if (searchResults[0]) {
                                toggle(searchResults[0]);
                            }
                        }
                    }}
                />
            </div>
            {term ? (
                <PlayerChips players={searchResults} onPick={toggle}>
                    {searchResults.length === 0 && (
                        <span className="small muted">
                            {t('player.noMatch', { q: query.trim() })}
                        </span>
                    )}
                    {!guest && (
                        <Chip onClick={() => setGuest(query.trim())}>
                            <Icon name="userPlus" size={16} />
                            {t('player.addNamed', { name: query.trim() })}
                        </Chip>
                    )}
                </PlayerChips>
            ) : (
                <>
                    {groups.map((group) => (
                        <div key={group.id} className="stack" style={{ gap: 6 }}>
                            <span className="small muted">{t(`quick.${group.id}`)}</span>
                            <PlayerChips players={group.players} onPick={toggle} />
                        </div>
                    ))}
                    {!placePlayers && rest.length > 0 && (
                        <details className={styles.everyone}>
                            <summary>
                                {t('quick.everyone')} · {rest.length}
                            </summary>
                            <PlayerChips players={rest} onPick={toggle} style={{ marginTop: 8 }} />
                        </details>
                    )}
                    {guest === null && (
                        <Button variant="ghost" size="small" onClick={() => setGuest('')}>
                            <Icon name="userPlus" size={18} />
                            {t('quick.guest')}
                        </Button>
                    )}
                </>
            )}
            {guest !== null && (
                <GuestForm
                    initialName={guest}
                    onCancel={() => setGuest(null)}
                    onCreated={(player) => {
                        setGuest(null);
                        toggle(player);
                    }}
                />
            )}
        </div>
    );
};

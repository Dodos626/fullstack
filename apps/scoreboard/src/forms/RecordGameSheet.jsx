import { useEffect, useMemo, useState } from 'react';
import styles from './RecordGameSheet.module.css';
import { Sheet } from '../components/Sheet';
import {
    Avatar,
    Button,
    Chip,
    ErrorBox,
    Field,
    Input,
    ChipRow,
    Segmented,
    Select,
    Textarea,
    useToast,
} from '../components/ui';
import { MetaFields, findCatalogGame } from './MetaFields';
import { PlayerSearch } from './PlayerSearch';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { useSubmit } from './useSubmit';
import { useApi } from '../hooks/useApi';
import { whenOpen } from './whenOpen';
import { Icon } from '../components/Icon';
import { getPresentation } from '../games/presentation';

const toLocalInput = (date) => {
    const value = new Date(date);
    value.setMinutes(value.getMinutes() - value.getTimezoneOffset());
    return value.toISOString().slice(0, 16);
};

const initialState = (game, leaderboard) => {
    if (game) {
        const coop = game.shape === 'coop';
        return {
            leaderboardId: leaderboard.id,
            shape: game.shape,
            players: game.participants.map((entry) => entry.player),
            placements: Object.fromEntries(
                game.participants
                    .filter((entry) => entry.placement)
                    .map((entry) => [entry.playerId, entry.placement])
            ),
            teams: Object.fromEntries(
                game.participants.map((entry) => [entry.playerId, entry.team || 1])
            ),
            scores: Object.fromEntries(
                game.participants
                    .filter((entry) => entry.score !== null && entry.score !== undefined)
                    .map((entry) => [entry.playerId, entry.score])
            ),
            participantMeta: Object.fromEntries(
                game.participants.map((entry) => [entry.playerId, entry.meta || {}])
            ),
            outcome: coop ? game.participants[0]?.result : undefined,
            placeMode: game.status === 'completed' ? 'select' : 'tap',
            draw: game.shape === '1v1' && game.participants[0]?.result === 'draw',
            meta: game.meta || {},
            notes: game.notes || '',
            playedAt: toLocalInput(game.playedAt),
            round: game.round,
            tableNumber: game.tableNumber,
        };
    }

    return {
        leaderboardId: leaderboard?.id,
        shape: leaderboard?.defaultShape || '1v1',
        players: [],
        placements: {},
        teams: {},
        scores: {},
        participantMeta: {},
        outcome: undefined,
        draw: false,
        meta: {},
        notes: '',
        playedAt: toLocalInput(new Date()),
        placeMode: 'tap',
    };
};

const usernameFor = (firstName, lastName) =>
    `${firstName}${lastName ? `.${lastName}` : ''}`
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\p{L}\p{N}._-]+/gu, '')
        .slice(0, 36);

// Adds a first-time player straight from the record sheet, with just a name.
const GuestForm = ({ onCreated, onCancel }) => {
    const { t } = useI18n();
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const { busy, error, run } = useSubmit(async () => {
        const base = usernameFor(firstName.trim(), lastName.trim()) || 'player';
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
            <div className={styles.guestRow}>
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

// Remembers the last leaderboard used for quick entry on the home page.
const LAST_KEY = 'scoreboard.lastLeaderboard';
const lastLeaderboard = (leaderboards) => {
    try {
        const id = Number(window.localStorage.getItem(LAST_KEY));
        return leaderboards.find((entry) => entry.id === id) || leaderboards[0];
    } catch {
        return leaderboards[0];
    }
};

// Tap players in finishing order. The last unplaced player fills in automatically;
// "Winner only" ranks everyone else joint 2nd. Ties need the dropdown mode.
const TapOrder = ({ state, setState, ordinal }) => {
    const { t } = useI18n();
    const { players, placements } = state;
    const placed = Object.keys(placements).length;
    const tap = (player) => {
        const copy = { ...placements };
        if (copy[player.id]) {
            // Untap: remove this player and everyone placed after them.
            const cut = copy[player.id];
            for (const [id, place] of Object.entries(copy)) {
                if (place >= cut) {
                    delete copy[id];
                }
            }
        } else {
            copy[player.id] = Math.max(0, ...Object.values(copy)) + 1;
            const left = players.filter((entry) => !copy[entry.id]);
            if (left.length === 1) {
                copy[left[0].id] = Math.max(...Object.values(copy)) + 1;
            }
        }
        setState({ ...state, placements: copy });
    };

    return (
        <div className="stack">
            <span className="small muted">{t('quick.tapOrderHint')}</span>
            <div className={styles.picker}>
                {players.map((player) => {
                    const place = placements[player.id];
                    return (
                        <button
                            key={player.id}
                            type="button"
                            className={`${styles.pick} ${place === 1 ? styles.pickWinner : place ? styles.pickActive : ''}`}
                            aria-pressed={Boolean(place)}
                            aria-label={`${player.displayName || player.username}${place ? ` · ${ordinal(place)}` : ''}`}
                            onClick={() => tap(player)}
                        >
                            {place && (
                                <span className={styles.pickBadge}>
                                    {place === 1 ? (
                                        <Icon name="crown" size={14} strokeWidth={2.4} />
                                    ) : (
                                        ordinal(place)
                                    )}
                                </span>
                            )}
                            <Avatar player={player} />
                            <span>{player.firstName || player.displayName}</span>
                        </button>
                    );
                })}
            </div>
            <div className="row-wrap">
                {players.length > 2 && (
                    <Chip
                        onClick={() => {
                            const winner =
                                Object.entries(placements).find(([, place]) => place === 1)?.[0] ??
                                null;
                            if (!winner) {
                                return;
                            }
                            setState({
                                ...state,
                                placements: Object.fromEntries(
                                    players.map((entry) => [
                                        entry.id,
                                        String(entry.id) === winner ? 1 : 2,
                                    ])
                                ),
                            });
                        }}
                        disabled={!Object.values(placements).includes(1)}
                    >
                        <Icon name="crown" size={16} />
                        {t('quick.winnerOnly')}
                    </Chip>
                )}
                <Chip onClick={() => setState({ ...state, placeMode: 'select' })}>
                    <Icon name="sliders" size={16} />
                    {t('quick.dropdowns')}
                </Chip>
                {placed > 0 && (
                    <Chip onClick={() => setState({ ...state, placements: {} })}>
                        <Icon name="undo" size={16} />
                        {t('quick.reset')}
                    </Chip>
                )}
            </div>
        </div>
    );
};

// Tap-first result entry: pick players, then tap the winner or the finishing order.
const ResultPicker = ({ state, setState }) => {
    const { t, language } = useI18n();
    const ordinal = (n) =>
        language === 'el'
            ? `${n}η`
            : `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
    const { players, shape, placements } = state;

    if (shape === 'coop') {
        return (
            <Field label={t('game.groupResult')}>
                <Segmented
                    value={state.outcome}
                    onChange={(outcome) => setState({ ...state, outcome })}
                    options={[
                        { value: 'win', label: t('game.groupWon') },
                        { value: 'loss', label: t('game.groupLost') },
                    ]}
                />
            </Field>
        );
    }

    if (shape === '1v1') {
        const winner = Object.entries(placements).find(
            ([, place]) => place === 1 && !state.draw
        )?.[0];

        return (
            <div className="stack">
                <span className={styles.step}>{t('game.pickWinner')}</span>
                <div className={styles.picker}>
                    {players.map((player) => {
                        const isWinner = String(player.id) === winner;
                        return (
                            <button
                                key={player.id}
                                type="button"
                                className={`${styles.pick} ${isWinner ? styles.pickWinner : ''} ${winner && !isWinner ? styles.pickLoser : ''}`}
                                aria-pressed={isWinner}
                                onClick={() => {
                                    const other = players.find((entry) => entry.id !== player.id);
                                    setState({
                                        ...state,
                                        draw: false,
                                        placements: {
                                            [player.id]: 1,
                                            ...(other ? { [other.id]: 2 } : {}),
                                        },
                                    });
                                }}
                            >
                                {isWinner && (
                                    <span className={styles.pickBadge}>
                                        <Icon name="crown" size={14} strokeWidth={2.4} />
                                    </span>
                                )}
                                <Avatar player={player} />
                                <span>{player.firstName || player.displayName}</span>
                            </button>
                        );
                    })}
                </div>
                <Chip
                    active={state.draw}
                    onClick={() =>
                        setState({
                            ...state,
                            draw: !state.draw,
                            placements: state.draw
                                ? {}
                                : Object.fromEntries(players.map((entry) => [entry.id, 1])),
                        })
                    }
                >
                    {t('game.draw')}
                </Chip>
                {players.length === 2 && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        {players.map((player) => (
                            <Field
                                key={player.id}
                                label={`${t('game.score')} · ${player.firstName || player.username}`}
                            >
                                <Input
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    value={state.scores[player.id] ?? ''}
                                    onChange={(event) =>
                                        setState({
                                            ...state,
                                            scores: {
                                                ...state.scores,
                                                [player.id]: event.target.value,
                                            },
                                        })
                                    }
                                />
                            </Field>
                        ))}
                    </div>
                )}
            </div>
        );
    }

    if (shape === 'teams') {
        const teamIds = players.map((player) => state.teams[player.id] || 1);
        const maxTeam = Math.max(2, state.teamCount || 0, ...teamIds);
        const teamList = Array.from({ length: maxTeam }, (_, index) => index + 1);
        return (
            <div className="stack">
                <span className="small muted">{t('game.teamHint')}</span>
                {teamList.map((team) => (
                    <div key={team} className={styles.teamBlock}>
                        <div className="spread">
                            <strong>
                                {placements[team] === 1 && (
                                    <Icon name="crown" size={18} className="accent" />
                                )}
                                {t('game.team')} {team}
                            </strong>
                            <Select
                                className={styles.placeSelect}
                                value={placements[team] ?? ''}
                                aria-label={`${t('game.place')} · ${t('game.team')} ${team}`}
                                onChange={(event) => {
                                    const copy = { ...placements };
                                    if (event.target.value) {
                                        copy[team] = Number(event.target.value);
                                    } else {
                                        delete copy[team];
                                    }
                                    setState({ ...state, placements: copy });
                                }}
                            >
                                <option value="">—</option>
                                {teamList.map((_, index) => (
                                    <option key={index + 1} value={index + 1}>
                                        {ordinal(index + 1)}
                                    </option>
                                ))}
                            </Select>
                        </div>
                        <div className="row-wrap">
                            {players.map((player) => (
                                <Chip
                                    key={player.id}
                                    active={(state.teams[player.id] || 1) === team}
                                    onClick={() =>
                                        setState({
                                            ...state,
                                            teams: { ...state.teams, [player.id]: team },
                                        })
                                    }
                                >
                                    {player.firstName || player.username}
                                </Chip>
                            ))}
                        </div>
                    </div>
                ))}
                <Button
                    size="small"
                    variant="ghost"
                    onClick={() => setState({ ...state, teamCount: maxTeam + 1 })}
                >
                    <Icon name="plus" />
                    {t('game.addTeam')}
                </Button>
            </div>
        );
    }

    // Free-for-all: tap players in finishing order (fast), or pick places from dropdowns
    // when there are ties. Both write the same placements map.
    if (state.placeMode !== 'select') {
        return <TapOrder state={state} setState={setState} ordinal={ordinal} />;
    }

    const setPlace = (playerId, value) => {
        const copy = { ...placements };
        if (value) {
            copy[playerId] = Number(value);
        } else {
            delete copy[playerId];
        }
        setState({ ...state, placements: copy });
    };
    const counts = Object.values(placements).reduce(
        (map, place) => ({ ...map, [place]: (map[place] || 0) + 1 }),
        {}
    );
    const missing = players.filter((player) => !placements[player.id]).length;

    return (
        <div className="stack">
            <div className="spread">
                <Button
                    size="small"
                    variant="ghost"
                    onClick={() => setState({ ...state, placeMode: 'tap' })}
                >
                    <Icon name="listOrdered" size={18} />
                    {t('quick.tapOrder')}
                </Button>
                <Button
                    size="small"
                    variant="ghost"
                    onClick={() =>
                        setState({
                            ...state,
                            placements: Object.fromEntries(
                                players.map((player, index) => [player.id, index + 1])
                            ),
                        })
                    }
                >
                    {t('game.fillOrder')}
                </Button>
            </div>
            <span className="small muted">{t('game.placeHint')}</span>
            <div className={styles.placeList}>
                {players.map((player) => {
                    const place = placements[player.id];
                    const tied = place && counts[place] > 1;
                    return (
                        <label
                            key={player.id}
                            className={`${styles.placeRow} ${place === 1 ? styles.placeRowWinner : ''}`}
                        >
                            <Avatar player={player} />
                            <span className="grow">
                                <strong className="ellipsis" style={{ display: 'block' }}>
                                    {player.displayName || player.username}
                                </strong>
                                {tied && (
                                    <span className="small" style={{ color: 'var(--accent-text)' }}>
                                        {t('game.tie')}
                                    </span>
                                )}
                            </span>
                            <Select
                                className={styles.placeSelect}
                                value={place ?? ''}
                                onChange={(event) => setPlace(player.id, event.target.value)}
                                aria-label={`${t('game.place')} · ${player.displayName || player.username}`}
                            >
                                <option value="">—</option>
                                {players.map((_, index) => (
                                    <option key={index + 1} value={index + 1}>
                                        {ordinal(index + 1)}
                                    </option>
                                ))}
                            </Select>
                        </label>
                    );
                })}
            </div>
            {missing > 0 && (
                <span className="small muted">{t('game.placesMissing', { n: missing })}</span>
            )}
        </div>
    );
};

const RecordGameSheetBody = ({
    open,
    leaderboards,
    placePlayers,
    tournament,
    nextTable,
    game,
    allowPending,
    rematch,
    onClose,
    onSaved,
    onRematch,
}) => {
    const { t, label } = useI18n();
    const { getGame, getFormat, gameFields, participantFields } = useGames();
    const toast = useToast();
    const [state, setState] = useState(() => {
        const start = initialState(
            game,
            game
                ? leaderboards[0]
                : leaderboards.find((entry) => entry.id === rematch?.leaderboardId) ||
                      lastLeaderboard(leaderboards)
        );
        // Rematch: same players, shape and details, fresh result.
        return rematch && !game
            ? {
                  ...start,
                  shape: rematch.shape,
                  players: rematch.participants.map((entry) => entry.player),
                  participantMeta: Object.fromEntries(
                      rematch.participants.map((entry) => [entry.playerId, entry.meta || {}])
                  ),
                  teams: Object.fromEntries(
                      rematch.participants.map((entry) => [entry.playerId, entry.team || 1])
                  ),
                  meta: rematch.meta?.title ? { title: rematch.meta.title } : {},
              }
            : start;
    });
    const [guestOpen, setGuestOpen] = useState(false);
    const [detailsOpen, setDetailsOpen] = useState(game?.status === 'completed');
    const [suggestions, setSuggestions] = useState({});
    const clubPlayers = useApi(placePlayers ? null : '/scoreboard/players');
    const recent = useApi(
        !game && !tournament && state.leaderboardId
            ? `/scoreboard/leaderboards/${state.leaderboardId}/recent`
            : null
    );
    const leaderboard =
        leaderboards.find((entry) => entry.id === state.leaderboardId) || leaderboards[0];
    const format = leaderboard ? getFormat(leaderboard.gameType, leaderboard.format) : null;
    const gFields = gameFields(leaderboard);
    const pFields = participantFields(leaderboard);
    const definition = getGame(leaderboard?.gameType);
    const catalogGame = findCatalogGame(definition?.catalog, state.meta.title);
    // Board games record each player's end score, named after the chosen title.
    const scoreLabel = definition?.score
        ? label(catalogGame?.score || definition.score.label)
        : null;

    useEffect(() => {
        if (!open || !leaderboard?.id) {
            return;
        }
        api.get(`/scoreboard/leaderboards/${leaderboard.id}/suggestions`)
            .then(setSuggestions)
            .catch(() => setSuggestions({}));
    }, [open, leaderboard?.id]);

    const selectedIds = useMemo(
        () => new Set(state.players.map((player) => player.id)),
        [state.players]
    );

    const togglePlayer = (player) => {
        if (selectedIds.has(player.id)) {
            const placements = { ...state.placements };
            delete placements[player.id];
            setState({
                ...state,
                players: state.players.filter((entry) => entry.id !== player.id),
                placements,
            });
            return;
        }
        if (state.shape === '1v1' && state.players.length >= 2) {
            return;
        }
        const remembered = recent.data?.lastMeta?.[player.id];
        setState({
            ...state,
            players: [...state.players, player],
            placements: state.shape === '1v1' ? {} : state.placements,
            participantMeta:
                remembered && !state.participantMeta[player.id]
                    ? { ...state.participantMeta, [player.id]: remembered }
                    : state.participantMeta,
        });
    };

    const addLineup = (lineup) =>
        setState({
            ...state,
            shape:
                lineup.shape && format?.shapes.includes(lineup.shape) ? lineup.shape : state.shape,
            players: lineup.players,
            placements: {},
            participantMeta: Object.fromEntries(
                lineup.players.map((player) => [
                    player.id,
                    state.participantMeta[player.id] || recent.data?.lastMeta?.[player.id] || {},
                ])
            ),
        });

    const buildBody = (status) => {
        const completed = status === 'completed';
        const participants = state.players.map((player) => {
            const team = state.shape === 'teams' ? state.teams[player.id] || 1 : null;
            const placement =
                state.shape === 'teams'
                    ? (state.placements[team] ?? null)
                    : state.shape === 'coop'
                      ? null
                      : (state.placements[player.id] ?? null);
            const score = state.scores[player.id];
            return {
                playerId: player.id,
                team,
                placement: completed ? placement : null,
                score: score === '' || score === undefined ? null : Number(score),
                meta: state.participantMeta[player.id] || {},
                ...(state.shape === '1v1' && completed
                    ? { result: state.draw ? 'draw' : placement === 1 ? 'win' : 'loss' }
                    : {}),
            };
        });

        return {
            shape: state.shape,
            status,
            ...(state.shape === 'coop' && completed ? { outcome: state.outcome } : {}),
            playedAt: new Date(state.playedAt).toISOString(),
            notes: state.notes,
            meta: state.meta,
            participants,
            ...(tournament
                ? {
                      round: state.round ?? Math.max(1, tournament.currentRound),
                      tableNumber: state.tableNumber ?? nextTable,
                  }
                : game
                  ? { round: game.round, tableNumber: game.tableNumber }
                  : {}),
        };
    };

    const { busy, error, run } = useSubmit(async (status) => {
        if (state.players.length === 0) {
            throw new Error(t('game.needPlayers'));
        }
        const body = buildBody(status);
        const saved = game
            ? await api.put(`/scoreboard/games/${game.id}`, body)
            : await api.post('/scoreboard/games', {
                  ...body,
                  leaderboardId: leaderboard.id,
                  ...(tournament ? { tournamentId: tournament.id } : {}),
              });
        try {
            window.localStorage.setItem(LAST_KEY, String(leaderboard.id));
        } catch {
            // Storage can be unavailable in private modes.
        }

        if (saved?.queued) {
            toast(t('quick.queued'), { duration: 5000 });
        } else if (game) {
            toast(t('game.recorded'));
        } else {
            toast(t('game.recorded'), {
                actions: [
                    {
                        label: t('quick.undo'),
                        icon: 'undo',
                        onClick: async () => {
                            await api.delete(`/scoreboard/games/${saved.id}`);
                            toast(t('quick.undone'));
                            onSaved?.(null);
                        },
                    },
                    ...(onRematch && !tournament
                        ? [
                              {
                                  label: t('quick.rematch'),
                                  icon: 'repeat',
                                  onClick: () => onRematch(saved),
                              },
                          ]
                        : []),
                ],
            });
        }
        onSaved?.(saved);
    });

    if (!leaderboard) {
        return null;
    }

    const known = placePlayers || clubPlayers.data || [];
    const pool = [
        ...known,
        ...state.players.filter((player) => !known.some((entry) => entry.id === player.id)),
    ];
    // Quick groups first: today's players, then regulars on this leaderboard, then everyone.
    const free = (list = []) => list.filter((player) => !selectedIds.has(player.id));
    const todayIds = new Set((recent.data?.today || []).map((player) => player.id));
    const groups = placePlayers
        ? [{ id: 'everyone', players: free(pool) }]
        : [
              { id: 'today', players: free(recent.data?.today) },
              {
                  id: 'regulars',
                  players: free(recent.data?.frequent).filter((player) => !todayIds.has(player.id)),
              },
          ].filter((group) => group.players.length);
    const shownIds = new Set(groups.flatMap((group) => group.players.map((player) => player.id)));
    const rest = free(pool).filter((player) => !shownIds.has(player.id));
    const lastLineup = recent.data?.lineups?.[0];
    const winner = state.players.find((player) =>
        state.shape === 'teams'
            ? state.placements[state.teams[player.id] || 1] === 1
            : state.placements[player.id] === 1
    );
    const isDraw =
        state.draw ||
        (state.shape !== 'teams' &&
            state.shape !== 'coop' &&
            state.players.length > 1 &&
            state.players.every((player) => state.placements[player.id] === 1));
    const dirty = !game && state.players.length > 0;
    const hasDetails = pFields.length > 0 || Boolean(scoreLabel);

    return (
        <Sheet
            open={open}
            title={
                game
                    ? game.status === 'completed'
                        ? t('game.editTitle')
                        : `${t('structure.enterResult')}${game.tableNumber ? ` · ${t('game.table')} ${game.tableNumber}` : ''}`
                    : tournament
                      ? `${t('tournament.addTable')} · ${t('tournament.round', { n: Math.max(1, tournament.currentRound) })}`
                      : t('game.record')
            }
            onClose={onClose}
            confirmClose={
                dirty
                    ? {
                          title: t('quick.discardTitle'),
                          body: t('quick.discardBody'),
                          keep: t('quick.keepEditing'),
                          discard: t('quick.discard'),
                      }
                    : undefined
            }
            footer={
                <>
                    {state.players.length > 1 && (winner || isDraw || state.outcome) && (
                        <span className={styles.summary}>
                            {isDraw
                                ? t('quick.summaryDraw', { n: state.players.length })
                                : state.shape === 'coop'
                                  ? `${t(state.outcome === 'win' ? 'game.groupWon' : 'game.groupLost')} · ${state.players.length}`
                                  : t('quick.summary', {
                                        winner:
                                            state.shape === 'teams'
                                                ? `${t('game.team')} ${state.teams[winner.id] || 1}`
                                                : winner.firstName || winner.displayName,
                                        n: state.players.length,
                                    })}
                        </span>
                    )}
                    {allowPending && (
                        <Button disabled={busy} onClick={() => run('pending')}>
                            {t('game.savePending')}
                        </Button>
                    )}
                    <Button variant="primary" disabled={busy} onClick={() => run('completed')}>
                        {busy ? t('common.saving') : t('game.saveResult')}
                    </Button>
                </>
            }
        >
            <div className="stack-lg">
                <ErrorBox error={error} />

                {leaderboards.length > 1 && !game && (
                    <ChipRow>
                        {leaderboards.map((entry) => (
                            <Chip
                                key={entry.id}
                                active={entry.id === leaderboard.id}
                                onClick={() =>
                                    entry.id !== leaderboard.id &&
                                    setState({
                                        ...state,
                                        leaderboardId: entry.id,
                                        shape: entry.defaultShape,
                                        placements: {},
                                        meta: {},
                                        participantMeta: {},
                                    })
                                }
                            >
                                <Icon name={getPresentation(entry.gameType).icon} size={16} />
                                {entry.name}
                            </Chip>
                        ))}
                    </ChipRow>
                )}

                {format && format.shapes.length > 1 && (
                    <Segmented
                        label={t('game.type')}
                        value={state.shape}
                        onChange={(shape) =>
                            setState({
                                ...state,
                                shape,
                                placements: {},
                                players:
                                    shape === '1v1' ? state.players.slice(0, 2) : state.players,
                            })
                        }
                        options={format.shapes.map((shape) => ({
                            value: shape,
                            label: t(`shape.${shape}`),
                        }))}
                    />
                )}

                {gFields.some((field) => field.required) && (
                    <div className="stack">
                        <MetaFields
                            fields={gFields.filter((field) => field.required)}
                            value={state.meta}
                            suggestions={suggestions}
                            format={leaderboard.format}
                            onChange={(meta) => setState({ ...state, meta })}
                        />
                    </div>
                )}

                <div className="stack">
                    <span className={styles.step}>1 · {t('game.players')}</span>
                    {state.players.length > 0 && (
                        <div className={styles.selectedBar}>
                            {state.players.map((player) => (
                                <Chip key={player.id} active onClick={() => togglePlayer(player)}>
                                    {player.displayName || player.username}
                                    <Icon name="x" size={16} label={t('common.remove')} />
                                </Chip>
                            ))}
                        </div>
                    )}
                    {lastLineup && state.players.length === 0 && (
                        <button
                            type="button"
                            className={styles.lineupButton}
                            onClick={() => addLineup(lastLineup)}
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
                    {groups.map((group) => (
                        <div key={group.id} className="stack" style={{ gap: 6 }}>
                            <span className="small muted">{t(`quick.${group.id}`)}</span>
                            <div className="row-wrap">
                                {group.players.map((player) => (
                                    <Chip key={player.id} onClick={() => togglePlayer(player)}>
                                        <Icon name="plus" size={16} />
                                        {player.displayName || player.username}
                                    </Chip>
                                ))}
                            </div>
                        </div>
                    ))}
                    {!placePlayers && rest.length > 0 && (
                        <details className={styles.everyone}>
                            <summary>
                                {t('quick.everyone')} · {rest.length}
                            </summary>
                            <div className="row-wrap" style={{ marginTop: 8 }}>
                                {rest.map((player) => (
                                    <Chip key={player.id} onClick={() => togglePlayer(player)}>
                                        <Icon name="plus" size={16} />
                                        {player.displayName || player.username}
                                    </Chip>
                                ))}
                            </div>
                        </details>
                    )}
                    <PlayerSearch exclude={selectedIds} onPick={togglePlayer} />
                    {!guestOpen ? (
                        <Button variant="ghost" size="small" onClick={() => setGuestOpen(true)}>
                            <Icon name="userPlus" size={18} />
                            {t('quick.guest')}
                        </Button>
                    ) : (
                        <GuestForm
                            onCancel={() => setGuestOpen(false)}
                            onCreated={(player) => {
                                setGuestOpen(false);
                                togglePlayer(player);
                            }}
                        />
                    )}
                </div>

                {state.players.length > 0 && (
                    <div className="stack">
                        <span className={styles.step}>2 · {t('leaderboard.standings')}</span>
                        <ResultPicker state={state} setState={setState} />
                    </div>
                )}

                {hasDetails && state.players.length > 0 && (
                    <div className="stack">
                        <button
                            type="button"
                            className={styles.detailsToggle}
                            aria-expanded={detailsOpen}
                            onClick={() => setDetailsOpen(!detailsOpen)}
                        >
                            <span className={styles.step}>3 · {t('game.details')}</span>
                            <span className="small muted grow">
                                {leaderboard.gameType === 'mtg'
                                    ? t('quick.details')
                                    : t('quick.detailsGeneric')}
                            </span>
                            <Icon name={detailsOpen ? 'up' : 'down'} size={20} />
                        </button>
                        {detailsOpen && gFields.some((field) => !field.required) && (
                            <MetaFields
                                fields={gFields.filter((field) => !field.required)}
                                value={state.meta}
                                suggestions={suggestions}
                                format={leaderboard.format}
                                onChange={(meta) => setState({ ...state, meta })}
                            />
                        )}
                        {detailsOpen &&
                            state.players.map((player) => (
                                <div key={player.id} className={styles.detailRow}>
                                    <div className="row">
                                        <Avatar player={player} />
                                        <strong className="grow ellipsis">
                                            {player.displayName || player.username}
                                        </strong>
                                        {scoreLabel && state.shape !== '1v1' && (
                                            <Input
                                                className={styles.scoreInput}
                                                type="number"
                                                inputMode="numeric"
                                                value={state.scores[player.id] ?? ''}
                                                placeholder={scoreLabel}
                                                aria-label={`${scoreLabel} · ${player.displayName || player.username}`}
                                                onChange={(event) =>
                                                    setState({
                                                        ...state,
                                                        scores: {
                                                            ...state.scores,
                                                            [player.id]: event.target.value,
                                                        },
                                                    })
                                                }
                                            />
                                        )}
                                    </div>
                                    {pFields.length > 0 && (
                                        <MetaFields
                                            compact
                                            fields={pFields}
                                            format={leaderboard.format}
                                            context={state.meta}
                                            value={state.participantMeta[player.id]}
                                            suggestions={suggestions}
                                            onChange={(meta) =>
                                                setState({
                                                    ...state,
                                                    participantMeta: {
                                                        ...state.participantMeta,
                                                        [player.id]: meta,
                                                    },
                                                })
                                            }
                                        />
                                    )}
                                </div>
                            ))}
                    </div>
                )}

                <details>
                    <summary
                        className="small muted"
                        style={{ cursor: 'pointer', padding: '8px 0' }}
                    >
                        {t('common.date')} · {t('common.notes')}
                        {format ? ` · ${label(format.name)}` : ''}
                    </summary>
                    <div className="stack" style={{ marginTop: 8 }}>
                        <Field label={t('game.playedAt')}>
                            <Input
                                type="datetime-local"
                                value={state.playedAt}
                                onChange={(event) =>
                                    setState({ ...state, playedAt: event.target.value })
                                }
                            />
                        </Field>
                        {(tournament || game?.tournamentId) && (
                            <div
                                style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}
                            >
                                <Field label={t('game.round')}>
                                    <Input
                                        type="number"
                                        inputMode="numeric"
                                        min={1}
                                        value={
                                            state.round ??
                                            (tournament ? Math.max(1, tournament.currentRound) : '')
                                        }
                                        onChange={(event) =>
                                            setState({
                                                ...state,
                                                round: Number(event.target.value) || null,
                                            })
                                        }
                                    />
                                </Field>
                                <Field label={t('game.table')}>
                                    <Input
                                        type="number"
                                        inputMode="numeric"
                                        min={1}
                                        value={state.tableNumber ?? nextTable ?? ''}
                                        onChange={(event) =>
                                            setState({
                                                ...state,
                                                tableNumber: Number(event.target.value) || null,
                                            })
                                        }
                                    />
                                </Field>
                            </div>
                        )}
                        <Field label={t('common.notes')}>
                            <Textarea
                                value={state.notes}
                                onChange={(event) =>
                                    setState({ ...state, notes: event.target.value })
                                }
                                maxLength={2000}
                            />
                        </Field>
                    </div>
                </details>
            </div>
        </Sheet>
    );
};

export const RecordGameSheet = whenOpen(RecordGameSheetBody);

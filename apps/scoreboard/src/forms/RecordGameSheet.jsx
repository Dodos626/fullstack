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
    };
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

    // Free-for-all: each player picks a finishing place; equal places are ties.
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
                <span className={styles.step}>{t('game.setOrder')}</span>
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
    onClose,
    onSaved,
}) => {
    const { t, label } = useI18n();
    const { getGame, getFormat, gameFields, participantFields } = useGames();
    const toast = useToast();
    const [state, setState] = useState(() => initialState(game, leaderboards[0]));
    const [suggestions, setSuggestions] = useState({});
    const clubPlayers = useApi(placePlayers ? null : '/scoreboard/players');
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
        setState({
            ...state,
            players: [...state.players, player],
            placements: state.shape === '1v1' ? {} : state.placements,
        });
    };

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
        toast(t('game.recorded'));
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

    return (
        <Sheet
            open={open}
            title={
                game
                    ? t('game.editTitle')
                    : tournament
                      ? `${t('tournament.addTable')} · ${t('tournament.round', { n: Math.max(1, tournament.currentRound) })}`
                      : t('game.record')
            }
            onClose={onClose}
            footer={
                <>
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
                    <Field label={t('place.leaderboards')}>
                        <Select
                            value={state.leaderboardId}
                            onChange={(event) => {
                                const next = leaderboards.find(
                                    (entry) => entry.id === Number(event.target.value)
                                );
                                setState({
                                    ...state,
                                    leaderboardId: next.id,
                                    shape: next.defaultShape,
                                    placements: {},
                                    meta: {},
                                    participantMeta: {},
                                });
                            }}
                        >
                            {leaderboards.map((entry) => (
                                <option key={entry.id} value={entry.id}>
                                    {entry.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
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

                {gFields.length > 0 && (
                    <div className="stack">
                        <MetaFields
                            fields={gFields}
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
                    {pool.length > 0 && (
                        <>
                            <span className="small muted">{t('game.recentPlayers')}</span>
                            <div className="row-wrap">
                                {pool
                                    .filter((player) => !selectedIds.has(player.id))
                                    .map((player) => (
                                        <Chip key={player.id} onClick={() => togglePlayer(player)}>
                                            <Icon name="plus" size={16} />
                                            {player.displayName || player.username}
                                        </Chip>
                                    ))}
                            </div>
                        </>
                    )}
                    <PlayerSearch exclude={selectedIds} onPick={togglePlayer} />
                </div>

                {state.players.length > 0 && (
                    <div className="stack">
                        <span className={styles.step}>2 · {t('leaderboard.standings')}</span>
                        <ResultPicker state={state} setState={setState} />
                    </div>
                )}

                {(pFields.length > 0 || scoreLabel) && state.players.length > 0 && (
                    <div className="stack">
                        <span className={styles.step}>3 · {t('game.details')}</span>
                        {state.players.map((player) => (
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

import styles from '../RecordGameSheet.module.css';
import { Avatar, Field, Input, Textarea } from '../../components/ui';
import { MetaFields } from '../MetaFields';
import { useI18n } from '../../i18n/I18nContext';
import { nameOf } from './helpers';
import { SavedDeckPicker } from './SavedDeckPicker';

// Exclusive flags (Longest Road, Largest Army) move to the player who just took them.
const moveExclusive = (fields, all, playerId, meta) => {
    const next = { ...all, [playerId]: meta };
    for (const field of fields.filter((entry) => entry.type === 'flag' && entry.exclusive)) {
        if (!meta[field.key] || all[playerId]?.[field.key]) {
            continue;
        }
        for (const [id, other] of Object.entries(next)) {
            if (String(id) !== String(playerId) && other?.[field.key]) {
                const copy = { ...other };
                delete copy[field.key];
                next[id] = copy;
            }
        }
    }
    return next;
};

// Details step (optional): game fields, then each player's deck, hero or faction and end
// score. Decks carried over from a player's last game are marked so changes are noticed.
export const Details = ({
    state,
    update,
    leaderboard,
    gFields,
    pFields,
    scoreLabel,
    suggestions,
}) => {
    const { t } = useI18n();
    const optional = gFields.filter((field) => !field.required);
    const anyPrefilled = state.players.some((player) => state.prefilled[player.id]);

    return (
        <div className="stack">
            <span className="small muted">
                {anyPrefilled ? t('quick.prefilledHint') : t('quick.detailsHint')}
            </span>
            {optional.length > 0 && (
                <MetaFields
                    fields={optional}
                    value={state.meta}
                    suggestions={suggestions}
                    format={leaderboard.format}
                    onChange={(meta) => update({ meta })}
                />
            )}
            {state.players.map((player) => (
                <div key={player.id} className={styles.detailRow}>
                    <div className="row">
                        <Avatar player={player} />
                        <strong className="grow ellipsis">{nameOf(player)}</strong>
                        {state.prefilled[player.id] && (
                            <span className={styles.prefilledTag}>{t('quick.prefilledTag')}</span>
                        )}
                        {scoreLabel && state.shape !== '1v1' && (
                            <Input
                                className={styles.scoreInput}
                                type="number"
                                inputMode="numeric"
                                value={state.scores[player.id] ?? ''}
                                placeholder={scoreLabel}
                                aria-label={`${scoreLabel} · ${nameOf(player)}`}
                                onChange={(event) => {
                                    const { value } = event.target;
                                    update((current) => ({
                                        scores: { ...current.scores, [player.id]: value },
                                    }));
                                }}
                            />
                        )}
                    </div>
                    {pFields.length > 0 && (
                        <SavedDeckPicker
                            player={player}
                            leaderboard={leaderboard}
                            value={state.participantMeta[player.id]}
                            onChange={(meta) =>
                                update((current) => ({
                                    participantMeta: {
                                        ...state.participantMeta,
                                        ...current.participantMeta,
                                        [player.id]: meta,
                                    },
                                    prefilled: { ...current.prefilled, [player.id]: false },
                                    cleared: { ...current.cleared, [player.id]: true },
                                }))
                            }
                        />
                    )}
                    {pFields.length > 0 && (
                        <MetaFields
                            compact
                            fields={pFields}
                            format={leaderboard.format}
                            context={state.meta}
                            value={state.participantMeta[player.id]}
                            suggestions={suggestions}
                            onChange={(meta) =>
                                update((current) => ({
                                    participantMeta: moveExclusive(
                                        pFields,
                                        // Starts from what is shown, including a carried-over deck.
                                        { ...state.participantMeta, ...current.participantMeta },
                                        player.id,
                                        // Manual identity changes detach from a saved deck.
                                        Object.fromEntries(
                                            Object.entries(meta).filter(
                                                ([key]) =>
                                                    key !== 'savedDeckId' ||
                                                    [
                                                        'commander',
                                                        'partner',
                                                        'hero',
                                                        'colors',
                                                    ].every(
                                                        (identity) =>
                                                            JSON.stringify(meta[identity]) ===
                                                            JSON.stringify(
                                                                state.participantMeta[player.id]?.[
                                                                    identity
                                                                ]
                                                            )
                                                    )
                                            )
                                        )
                                    ),
                                    prefilled: { ...current.prefilled, [player.id]: false },
                                    // Clearing a carried-over deck keeps it cleared.
                                    cleared: {
                                        ...current.cleared,
                                        [player.id]: !Object.keys(meta).length,
                                    },
                                }))
                            }
                        />
                    )}
                </div>
            ))}
        </div>
    );
};

// Collapsed extras: date, round and table for tournament games, and notes.
export const MoreFields = ({ state, update, format, tournament, game, nextTable }) => {
    const { t, label } = useI18n();
    const numberField = (key) => (event) => update({ [key]: Number(event.target.value) || null });

    return (
        <details>
            <summary className={styles.moreSummary}>
                {t('common.date')} · {t('common.notes')}
                {format ? ` · ${label(format.name)}` : ''}
            </summary>
            <div className="stack" style={{ marginTop: 8 }}>
                <Field label={t('game.playedAt')}>
                    <Input
                        type="datetime-local"
                        value={state.playedAt}
                        onChange={(event) => update({ playedAt: event.target.value })}
                    />
                </Field>
                {(tournament || game?.tournamentId) && (
                    <div className={styles.twoCol}>
                        <Field label={t('game.round')}>
                            <Input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                value={
                                    state.round ??
                                    (tournament ? Math.max(1, tournament.currentRound) : '')
                                }
                                onChange={numberField('round')}
                            />
                        </Field>
                        <Field label={t('game.table')}>
                            <Input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                value={state.tableNumber ?? nextTable ?? ''}
                                onChange={numberField('tableNumber')}
                            />
                        </Field>
                    </div>
                )}
                <Field label={t('common.notes')}>
                    <Textarea
                        value={state.notes}
                        onChange={(event) => update({ notes: event.target.value })}
                        maxLength={2000}
                    />
                </Field>
            </div>
        </details>
    );
};

import styles from '../RecordGameSheet.module.css';
import { Avatar, Field, Input, Textarea } from '../../components/ui';
import { MetaFields } from '../MetaFields';
import { useI18n } from '../../i18n/I18nContext';
import { Icon } from '../../components/Icon';

const nameOf = (player) => player.displayName || player.username;

// Step 3: optional game fields, then per player end score and deck details.
export const Details = ({
    state,
    update,
    leaderboard,
    gFields,
    pFields,
    scoreLabel,
    suggestions,
    open,
    onToggle,
}) => {
    const { t } = useI18n();
    const optional = gFields.filter((field) => !field.required);
    const anyPrefilled = state.players.some((player) => state.prefilled[player.id]);

    return (
        <div className="stack">
            <button
                type="button"
                className={styles.detailsToggle}
                aria-expanded={open}
                onClick={onToggle}
            >
                <span className={styles.step}>3 · {t('game.details')}</span>
                <span className="small muted grow">
                    {anyPrefilled
                        ? t('quick.prefilledHint')
                        : leaderboard.gameType === 'mtg'
                          ? t('quick.details')
                          : t('quick.detailsGeneric')}
                </span>
                <Icon name={open ? 'up' : 'down'} size={20} />
            </button>
            {open && optional.length > 0 && (
                <MetaFields
                    fields={optional}
                    value={state.meta}
                    suggestions={suggestions}
                    format={leaderboard.format}
                    onChange={(meta) => update({ meta })}
                />
            )}
            {open &&
                state.players.map((player) => (
                    <div key={player.id} className={styles.detailRow}>
                        <div className="row">
                            <Avatar player={player} />
                            <strong className="grow ellipsis">{nameOf(player)}</strong>
                            {state.prefilled[player.id] && (
                                <span className={styles.prefilledTag}>
                                    {t('quick.prefilledTag')}
                                </span>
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
                            <MetaFields
                                compact
                                fields={pFields}
                                format={leaderboard.format}
                                context={state.meta}
                                value={state.participantMeta[player.id]}
                                suggestions={suggestions}
                                onChange={(meta) =>
                                    update((current) => ({
                                        participantMeta: {
                                            ...current.participantMeta,
                                            [player.id]: meta,
                                        },
                                        prefilled: { ...current.prefilled, [player.id]: false },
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

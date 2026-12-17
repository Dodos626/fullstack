import styles from '../RecordGameSheet.module.css';
import { Avatar, Chip, Input } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../i18n/I18nContext';
import { unitScore } from './state';
import { nameOf, useOrdinal } from './helpers';

const ScoreInput = ({ player, value, scoreLabel, update }) => (
    <Input
        className={styles.scoreInput}
        type="number"
        inputMode="numeric"
        min={-99}
        max={999}
        value={value ?? ''}
        placeholder={scoreLabel}
        aria-label={`${scoreLabel} · ${nameOf(player)}`}
        onChange={(event) => {
            const { value: next } = event.target;
            update((current) => ({
                scores: { ...current.scores, [player.id]: next },
            }));
        }}
    />
);

// Tap the tied players in tiebreak order (initiative order in TI4, spice etc. in Dune).
const Tiebreak = ({ tie, unitName, format, scoreLabel, update }) => {
    const { t, label } = useI18n();
    const ordinal = useOrdinal();
    const tap = (unit) =>
        update((current) => {
            const order = (current.tiebreak?.[tie.score] || []).filter((entry) =>
                tie.units.includes(entry)
            );
            const next = order.includes(unit)
                ? order.slice(0, order.indexOf(unit))
                : [...order, unit];
            // The last untapped one fills in by itself.
            const left = tie.units.filter((entry) => !next.includes(entry));
            return {
                tiebreak: {
                    ...current.tiebreak,
                    [tie.score]: left.length === 1 ? [...next, left[0]] : next,
                },
            };
        });

    return (
        <div className={styles.tiebreak} role="group" aria-label={t('game.tiebreak')}>
            <span className="small">
                <Icon name="listOrdered" size={16} />{' '}
                {t('game.tiedOn', { n: tie.score, label: scoreLabel })} ·{' '}
                {label(format.scored.tiebreak) || t('game.tiebreakHint')}
            </span>
            <div className="row-wrap">
                {tie.units.map((unit) => {
                    const index = tie.order.indexOf(unit);
                    return (
                        <Chip
                            key={unit}
                            active={index >= 0}
                            aria-pressed={index >= 0}
                            onClick={() => tap(unit)}
                        >
                            {index >= 0 && <strong>{ordinal(index + 1)}</strong>}
                            {unitName(unit)}
                        </Chip>
                    );
                })}
            </div>
        </div>
    );
};

// Result step for formats decided by points (TI4, Dune, Catan): everyone enters their
// victory points and the order follows. `state` comes from withScoredPlaces.
export const ScoreEntry = ({ state, update, format, scoreLabel, detailFor, onTeamChange }) => {
    const { t } = useI18n();
    const ordinal = useOrdinal();
    const { players, placements } = state;
    const teams = state.shape === 'teams';
    const teamCount = format.teams?.count || 2;
    const unitOf = (player) => (teams ? state.teams[player.id] || 1 : player.id);
    const unitName = (unit) =>
        teams
            ? `${t('game.team')} ${unit}`
            : nameOf(players.find((player) => player.id === unit) || {});

    const row = (player) => {
        const place = teams ? null : placements[player.id];
        return (
            <div
                key={player.id}
                className={`${styles.placeRow} ${place === 1 ? styles.placeRowWinner : ''}`}
            >
                <span className={styles.scorePlace} aria-hidden="true">
                    {place === 1 ? <Icon name="crown" size={18} /> : place ? ordinal(place) : ''}
                </span>
                <Avatar player={player} />
                <span className="grow">
                    <strong className="ellipsis" style={{ display: 'block' }}>
                        {nameOf(player)}
                    </strong>
                    {detailFor(player) && (
                        <span className="small muted ellipsis" style={{ display: 'block' }}>
                            {detailFor(player)}
                        </span>
                    )}
                </span>
                <ScoreInput
                    player={player}
                    value={state.scores[player.id]}
                    scoreLabel={scoreLabel}
                    update={update}
                />
            </div>
        );
    };

    return (
        <div className="stack">
            <span className="small muted">
                {teams ? t('game.scoreTeamsHint') : t('game.scoreHint', { label: scoreLabel })}
            </span>
            {teams ? (
                Array.from({ length: teamCount }, (_, index) => index + 1).map((team) => {
                    const total = unitScore(state, team);
                    const members = players.filter((player) => unitOf(player) === team);
                    return (
                        <div key={team} className={styles.teamBlock}>
                            <div className="spread">
                                <strong>
                                    {placements[team] === 1 && (
                                        <Icon name="crown" size={18} className="accent" />
                                    )}
                                    {t('game.team')} {team}
                                    {placements[team] ? ` · ${ordinal(placements[team])}` : ''}
                                </strong>
                                <span className="small muted tabular">
                                    {total ?? '–'} {scoreLabel}
                                </span>
                            </div>
                            <div className="row-wrap">
                                {players.map((player) => (
                                    <Chip
                                        key={player.id}
                                        active={unitOf(player) === team}
                                        onClick={() => onTeamChange(player, team)}
                                    >
                                        {player.firstName || player.username}
                                    </Chip>
                                ))}
                            </div>
                            {members.length > 0 && (
                                <div className={styles.placeList}>{members.map(row)}</div>
                            )}
                        </div>
                    );
                })
            ) : (
                <div className={styles.placeList}>{players.map(row)}</div>
            )}
            {state.ties.map((tie) => (
                <Tiebreak
                    key={tie.score}
                    tie={tie}
                    unitName={unitName}
                    format={format}
                    scoreLabel={scoreLabel}
                    update={update}
                />
            ))}
        </div>
    );
};

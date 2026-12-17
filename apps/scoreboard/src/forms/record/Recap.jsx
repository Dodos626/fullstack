import styles from '../RecordGameSheet.module.css';
import { Avatar } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../i18n/I18nContext';
import { metaSummary } from '../../components/MetaValue';
import { Mana } from '../../components/ui';
import { matchScore } from './state';
import { nameOf, useOrdinal } from './helpers';

// Last step: what will be saved, with a link back to each step to change it.
export const Recap = ({ state, steps, onGo, bestOf, gFields, pFields, scoreLabel }) => {
    const { t, label } = useI18n();
    const ordinal = useOrdinal();
    const match = state.shape === '1v1' && bestOf > 1;
    const { wins } = matchScore(state.games, bestOf);
    const placeOf = (player) =>
        state.shape === 'teams'
            ? state.placements[state.teams[player.id] || 1]
            : state.placements[player.id];
    const resultOf = (player, index) => {
        if (state.shape === 'coop') {
            return t(state.outcome === 'win' ? 'game.groupWon' : 'game.groupLost');
        }
        if (match) {
            return String(wins[index]);
        }
        if (state.shape === '1v1') {
            return state.draw
                ? t('game.draw')
                : placeOf(player) === 1
                  ? t('result.win')
                  : t('result.loss');
        }
        return placeOf(player) ? ordinal(placeOf(player)) : '–';
    };
    const ordered = [...state.players]
        .map((player, index) => ({ player, index }))
        .sort((a, b) =>
            state.shape === '1v1' || state.shape === 'coop'
                ? 0
                : (placeOf(a.player) ?? 99) - (placeOf(b.player) ?? 99)
        );
    const gameDetails = metaSummary(
        gFields.filter((field) => state.meta[field.key] !== undefined),
        state.meta,
        label
    );
    const edit = (id) => {
        const index = steps.findIndex((step) => step.id === id);
        return index >= 0 ? (
            <button type="button" className={styles.recapEdit} onClick={() => onGo(index)}>
                <Icon name="edit" size={14} />
                {t('common.edit')}
            </button>
        ) : null;
    };

    return (
        <div className="stack">
            <section className={styles.recapBlock} aria-label={t('game.result')}>
                <div className="spread">
                    <strong>
                        {match ? t('match.bestOf', { n: bestOf }) : t(`shape.${state.shape}`)}
                    </strong>
                    {edit('result')}
                </div>
                <ul className={styles.recapList}>
                    {ordered.map(({ player, index }) => {
                        const winner = match
                            ? wins[index] > wins[1 - index]
                            : placeOf(player) === 1;
                        const details = metaSummary(
                            pFields,
                            state.participantMeta[player.id],
                            label
                        );
                        const colors = state.participantMeta[player.id]?.colors;
                        return (
                            <li key={player.id} className={winner ? styles.recapWinner : ''}>
                                <Avatar player={player} />
                                <span className="grow">
                                    <strong className="ellipsis" style={{ display: 'block' }}>
                                        {winner && <Icon name="crown" size={14} />} {nameOf(player)}
                                        {state.shape === 'teams' &&
                                            ` · ${t('game.team')} ${state.teams[player.id] || 1}`}
                                    </strong>
                                    {(details || colors) && (
                                        <span className="small muted row" style={{ gap: 6 }}>
                                            {colors && <Mana colors={colors} size={14} />}
                                            <span className="ellipsis">{details}</span>
                                        </span>
                                    )}
                                </span>
                                <span className={styles.recapResult}>
                                    {resultOf(player, index)}
                                    {scoreLabel &&
                                        state.scores[player.id] !== undefined &&
                                        state.scores[player.id] !== '' &&
                                        !match && (
                                            <span className="small muted">
                                                {' '}
                                                · {state.scores[player.id]} {scoreLabel}
                                            </span>
                                        )}
                                </span>
                            </li>
                        );
                    })}
                </ul>
                {match && state.games.length > 0 && (
                    <p className="small muted" style={{ margin: 0 }}>
                        {state.games
                            .map((winner, index) =>
                                t('match.gameShort', {
                                    n: index + 1,
                                    who:
                                        winner === 'draw'
                                            ? t('game.draw')
                                            : state.players[winner === 'a' ? 0 : 1].firstName ||
                                              nameOf(state.players[winner === 'a' ? 0 : 1]),
                                })
                            )
                            .join(' · ')}
                    </p>
                )}
            </section>
            {(gameDetails || state.notes) && (
                <section className={styles.recapBlock} aria-label={t('game.details')}>
                    <div className="spread">
                        <strong>{t('game.details')}</strong>
                        {edit('details')}
                    </div>
                    {gameDetails && <span className="small">{gameDetails}</span>}
                    {state.notes && <span className="small muted">{state.notes}</span>}
                </section>
            )}
        </div>
    );
};

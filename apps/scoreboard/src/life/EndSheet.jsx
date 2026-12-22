import { useState } from 'react';
import styles from './LifeCounter.module.css';
import { Sheet } from '../components/Sheet';
import { Button, Chip } from '../components/ui';
import { Icon } from '../components/Icon';
import { useI18n } from '../i18n/I18nContext';
import { useOrdinal } from '../forms/record/helpers';
import { seatName } from './names';
import {
    canJoint,
    endMatchGame,
    gameResult,
    matchState,
    prefillOf,
    resultOf,
    standings,
    unnamedSeats,
} from './session';

// The end of a game: who won (asked only when the counter can't tell), places so far,
// "everyone else joint 2nd", and naming any seat still without a player. Best-of matches
// end one game at a time.
export const EndSheet = ({ session, onClose, onNextGame, onConclude, onPickSeat }) => {
    const { t } = useI18n();
    const ordinal = useOrdinal();
    const [winner, setWinner] = useState(null);
    const [draw, setDraw] = useState(false);
    const [joint, setJoint] = useState(false);
    const [matchEnded, setMatchEnded] = useState(false);
    const { alive } = standings(session);
    const base = resultOf(session);
    const result = resultOf(session, { winner, draw, joint });
    const nameOfSeat = (seat) => seatName(seat, session.seats.indexOf(seat), t);
    const match = session.bestOf > 1 ? matchState(session) : null;
    // Everyone out together is a draw unless someone has to advance.
    const topTie = base.decided && base.draw;
    const askWinner = !base.decided || (topTie && session.needsWinner);
    const candidates = base.decided ? base.tiers[0] : alive;
    const decided = result.decided && !(session.needsWinner && result.draw);
    // Joint 2nd changes casual placements only; tournament pods keep their full order.
    const offerJoint =
        !session.tournament && !match && canJoint(resultOf(session, { winner, draw }).tiers);
    const unnamed = unnamedSeats(session);
    const games = match && decided ? [...session.games, gameResult(session, result)] : null;
    const finished = match ? (games ? matchState(session, games).finished : false) : true;
    const endsMatch = match && (finished || matchEnded);

    const conclude = () => {
        if (match) {
            onConclude(
                prefillOf(session, result, {
                    games: decided ? games : session.games,
                    matchEnded: !finished,
                })
            );
            return;
        }
        onConclude(prefillOf(session, result));
    };

    const ready = match && matchEnded && !decided ? session.games.length > 0 : decided;

    return (
        <Sheet
            open
            title={
                match
                    ? endsMatch
                        ? t('life.concludeMatch')
                        : t('life.endGameN', { n: session.games.length + 1 })
                    : t('life.conclude')
            }
            onClose={onClose}
            footer={
                <>
                    <Button onClick={onClose}>
                        <Icon name="back" size={18} />
                        {t('life.keepPlaying')}
                    </Button>
                    {match && !endsMatch ? (
                        <Button
                            variant="primary"
                            disabled={!decided}
                            onClick={() => onNextGame(endMatchGame(session, result))}
                        >
                            {t('life.nextGame', { n: session.games.length + 2 })}
                            <Icon name="next" size={18} />
                        </Button>
                    ) : (
                        <Button
                            variant="primary"
                            disabled={!ready || unnamed.length > 0}
                            onClick={conclude}
                        >
                            <Icon name="check" size={18} />
                            {t('life.toResult')}
                        </Button>
                    )}
                </>
            }
        >
            <div className="stack-lg">
                {askWinner && (
                    <div className="stack">
                        <span className="small" style={{ fontWeight: 700 }}>
                            {topTie ? t('life.whoAdvances') : t('life.whoWon')}
                        </span>
                        <div className={styles.endPicks}>
                            {candidates.map((seat) => (
                                <Chip
                                    key={seat.key}
                                    active={!draw && winner === seat.key}
                                    aria-pressed={!draw && winner === seat.key}
                                    onClick={() => {
                                        setDraw(false);
                                        setWinner(seat.key);
                                    }}
                                >
                                    <Icon name="crown" size={16} />
                                    {nameOfSeat(seat)} · {seat.life}
                                </Chip>
                            ))}
                            {!session.needsWinner && (
                                <Chip
                                    active={draw}
                                    aria-pressed={draw}
                                    onClick={() => {
                                        setDraw(!draw);
                                        setWinner(null);
                                    }}
                                >
                                    {session.shape === 'ffa' ? t('life.podDrawn') : t('game.draw')}
                                </Chip>
                            )}
                        </div>
                        {!topTie && <span className="small muted">{t('life.whoWonHint')}</span>}
                    </div>
                )}

                {decided && (
                    <ol className={styles.endList}>
                        {result.tiers.flatMap((tier) =>
                            tier.map((seat) => {
                                const place = result.placements[seat.key];
                                return (
                                    <li
                                        key={seat.key}
                                        className={place === 1 ? styles.endWinner : ''}
                                    >
                                        <span className={styles.endPlace}>
                                            {place === 1 ? (
                                                <Icon name="crown" size={16} />
                                            ) : (
                                                ordinal(place)
                                            )}
                                        </span>
                                        <strong className="grow ellipsis">
                                            {nameOfSeat(seat)}
                                        </strong>
                                        {!seat.player && !match && (
                                            <Button
                                                size="small"
                                                onClick={() => onPickSeat(seat.key)}
                                            >
                                                {t('life.whoPlayed')}
                                            </Button>
                                        )}
                                        <span className="small muted tabular">{seat.life}</span>
                                    </li>
                                );
                            })
                        )}
                    </ol>
                )}

                {decided && result.draw && !match && (
                    <span className="small muted">{t('life.drawHint')}</span>
                )}

                {offerJoint && (
                    <div className={styles.jointBox}>
                        <span className="small">{t('life.jointHint')}</span>
                        <Chip active={joint} aria-pressed={joint} onClick={() => setJoint(!joint)}>
                            {joint ? <Icon name="check" size={16} /> : null}
                            {t('life.joint')}
                        </Chip>
                    </div>
                )}

                {match && (
                    <div className="stack" style={{ gap: 8 }}>
                        <span className="small muted">
                            {t('match.bestOf', { n: session.bestOf })} · {match.wins[0]}–
                            {match.wins[1]}
                            {games && !finished
                                ? ` → ${matchState(session, games).wins.join('–')}`
                                : ''}
                        </span>
                        {!finished && (session.games.length > 0 || decided) && (
                            <div className="row-wrap">
                                <Chip
                                    active={matchEnded}
                                    aria-pressed={matchEnded}
                                    onClick={() => setMatchEnded(!matchEnded)}
                                >
                                    {t('match.endHere')}
                                </Chip>
                            </div>
                        )}
                        {unnamed.length > 0 && endsMatch && (
                            <div className="stack" style={{ gap: 8 }}>
                                {unnamed.map((seat) => (
                                    <div key={seat.key} className="spread">
                                        <strong>{nameOfSeat(seat)}</strong>
                                        <Button size="small" onClick={() => onPickSeat(seat.key)}>
                                            {t('life.whoPlayed')}
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {unnamed.length > 0 && (!match || endsMatch) && (
                    <span className="small" style={{ color: 'var(--accent-text)' }} role="status">
                        {t('life.nameSeats', { n: unnamed.length })}
                    </span>
                )}
            </div>
        </Sheet>
    );
};

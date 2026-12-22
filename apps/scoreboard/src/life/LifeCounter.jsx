import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './LifeCounter.module.css';
import { Icon } from '../components/Icon';
import { Button, useConfirm, useToast } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { useI18n } from '../i18n/I18nContext';
import { useApi } from '../hooks/useApi';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useCountdown } from '../hooks/useCountdown';
import { useLife } from './LifeContext';
import { SeatSheet } from './SeatSheet';
import { EndSheet } from './EndSheet';
import { seatName } from './names';
import { heroHealth } from './setup';
import {
    SETTLE_MS,
    adjust,
    alive,
    backIn,
    canUndo,
    knockOut,
    matchState,
    placesSoFar,
    remember,
    removable,
    removeSeat,
    resetLife,
    setHeroLife,
    setMeta,
    setPlayer,
    setSeatCount,
    setStart,
    settle,
    undo,
} from './session';
import { useOrdinal } from '../forms/record/helpers';
import { AVATAR_COLORS } from '../games/presentation';

const HOLD_MS = 450;
const REPEAT_MS = 400;

// Which way each seat faces around a table: two players face each other; small pods sit
// on both long sides; big pods stay upright in a grid so names stay readable.
const layoutFor = (count, upright) => {
    if (upright || count > 6) {
        return { columns: count <= 4 ? 1 : 2, rotations: Array(count).fill(0), grid: true };
    }
    if (count === 2) {
        return { columns: 1, rotations: [180, 0], grid: false };
    }
    if (count === 3) {
        return { columns: 2, rotations: [90, 270, 0], wide: [2], grid: false };
    }
    const left = Math.ceil(count / 2);
    return {
        columns: 2,
        // Left column faces right (90°), right column faces left (270°).
        rotations: Array.from({ length: count }, (_, index) => (index < left ? 90 : 270)),
        order: Array.from({ length: count }, (_, index) =>
            index < left ? { column: 1, row: index + 1 } : { column: 2, row: index - left + 1 }
        ),
        grid: false,
    };
};

const vibrate = (pattern) => {
    try {
        navigator.vibrate?.(pattern);
    } catch {
        // Not supported.
    }
};

// One half of a panel: a tap steps by 1, holding steps by 10 and repeats.
const StepButton = ({ sign, className, label, onStep, children }) => {
    const timers = useRef({ hold: null, repeat: null, held: false });

    useEffect(() => {
        const current = timers.current;
        return () => {
            clearTimeout(current.hold);
            clearInterval(current.repeat);
        };
    }, []);

    const stop = () => {
        clearTimeout(timers.current.hold);
        clearInterval(timers.current.repeat);
    };

    return (
        <button
            type="button"
            className={className}
            aria-label={label}
            onPointerDown={(event) => {
                if (event.button > 0) return;
                stop();
                timers.current.held = false;
                timers.current.hold = setTimeout(() => {
                    timers.current.held = true;
                    onStep(sign * 10);
                    vibrate(15);
                    timers.current.repeat = setInterval(() => onStep(sign * 10), REPEAT_MS);
                }, HOLD_MS);
            }}
            onPointerUp={stop}
            onPointerLeave={stop}
            onPointerCancel={stop}
            onContextMenu={(event) => event.preventDefault()}
            onClick={() => {
                if (!timers.current.held) {
                    onStep(sign);
                }
                timers.current.held = false;
            }}
        >
            {children}
        </button>
    );
};

// One player's panel. The left half takes life away, the right half adds it; holding
// steps by 10. The running change shows until it settles.
const Seat = ({ seat, index, rotation, style, place, delta, onStep, onOpen, t, ordinal }) => {
    const name = seatName(seat, index, t);
    const out = Boolean(seat.out);

    return (
        <section
            className={`${styles.seat} ${out ? styles.seatOut : ''}`}
            style={{ '--seat-color': AVATAR_COLORS[index % AVATAR_COLORS.length], ...style }}
            aria-label={name}
        >
            <div className={styles.seatInner} data-rotation={rotation}>
                <button
                    type="button"
                    className={styles.seatName}
                    onClick={onOpen}
                    aria-label={`${name} · ${t('life.seatSettings')}`}
                >
                    <span className="ellipsis">{name}</span>
                    {seat.meta?.commander || seat.meta?.hero ? (
                        <span className={styles.seatDeck}>
                            {seat.meta.commander || seat.meta.hero}
                        </span>
                    ) : null}
                    <Icon name="edit" size={14} />
                </button>
                <div className={styles.lifeRow}>
                    <StepButton
                        sign={-1}
                        className={`${styles.half} ${styles.minus}`}
                        label={t('life.minus', { name })}
                        onStep={onStep}
                    >
                        <Icon name="minus" size={28} strokeWidth={2.6} />
                    </StepButton>
                    <span className={styles.life} aria-hidden="true">
                        {out ? <Icon name="skull" size={44} /> : seat.life}
                    </span>
                    <StepButton
                        sign={1}
                        className={`${styles.half} ${styles.plus}`}
                        label={t('life.plus', { name })}
                        onStep={onStep}
                    >
                        <Icon name="plus" size={28} strokeWidth={2.6} />
                    </StepButton>
                </div>
                <span className={styles.seatFoot} aria-hidden="true">
                    {delta ? (
                        <span className={delta > 0 ? styles.deltaUp : styles.deltaDown}>
                            {delta > 0 ? `+${delta}` : delta}
                        </span>
                    ) : out ? (
                        `${seat.life} · ${place ? ordinal(place) : ''}`
                    ) : null}
                </span>
            </div>
        </section>
    );
};

const Timer = ({ tournament }) => {
    const countdown = useCountdown(tournament?.roundEndsAt, tournament?.serverTime);
    if (!countdown) return null;
    return (
        <span className={`${styles.timer} ${countdown.expired ? styles.timerUp : ''}`} role="timer">
            {countdown.text}
        </span>
    );
};

// The full-screen life counter.
export const LifeCounter = () => {
    const { t } = useI18n();
    const ordinal = useOrdinal();
    const toast = useToast();
    const confirm = useConfirm();
    const life = useLife();
    const { session, update, minimise, discard, conclude } = life;
    const root = useRef(null);
    const [deltas, setDeltas] = useState({});
    const [seatOpen, setSeatOpen] = useState(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [ending, setEnding] = useState(false);
    // Naming a seat from the end screen goes back to it afterwards.
    const [returnToEnd, setReturnToEnd] = useState(false);
    const closeSeat = () => {
        setSeatOpen(null);
        if (returnToEnd) {
            setReturnToEnd(false);
            setEnding(true);
        }
    };
    const [status, setStatus] = useState('');
    const settleTimers = useRef({});
    const pending = useRef(new Set());
    const sessionRef = useRef(session);
    useEffect(() => {
        sessionRef.current = session;
    });
    // Live tournament data for the round timer and to know when the table changed.
    const tournamentState = useApi(
        session?.tournament ? `/scoreboard/tournaments/${session.tournament.id}` : null,
        null,
        { interval: 30000 }
    );
    const recent = useApi(
        session && !session.locked
            ? `/scoreboard/leaderboards/${session.leaderboard.id}/recent`
            : null
    );
    const suggestions = useApi(
        session ? `/scoreboard/leaderboards/${session.leaderboard.id}/suggestions` : null
    );

    useFocusTrap(root, Boolean(session), { initialFocus: true });

    // Keep pinch-zoom and pull-to-refresh off while counting.
    useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        document.documentElement.classList.add('life-open');
        return () => {
            document.body.style.overflow = previous;
            document.documentElement.classList.remove('life-open');
        };
    }, []);

    // Closing mid-burst (minimise, back gesture) still runs the knock-out check.
    useEffect(() => {
        const timers = settleTimers.current;
        const keys = pending.current;
        return () => {
            Object.values(timers).forEach(clearTimeout);
            if (keys.size) {
                const settled = [...keys];
                keys.clear();
                update((current) => (current ? settle(current, settled) : current));
            }
        };
    }, [update]);

    if (!session) {
        return null;
    }

    const announce = (next, before) => {
        const went = next.seats.filter(
            (seat) => seat.out && !before.seats.find((entry) => entry.key === seat.key)?.out
        );
        if (went.length) {
            vibrate([30, 40, 30]);
            const left = alive(next).length;
            setStatus(
                t('life.outStatus', {
                    names: went
                        .map((seat) => seatName(seat, next.seats.indexOf(seat), t))
                        .join(', '),
                    n: left,
                })
            );
        }
    };

    // A burst of taps on one seat is one undo step and one knock-out check.
    const step = (key, amount) => {
        if (!pending.current.has(key)) {
            pending.current.add(key);
            update((current) => remember(current));
        }
        update((current) => adjust(current, key, amount));
        setDeltas((current) => ({ ...current, [key]: (current[key] || 0) + amount }));
        clearTimeout(settleTimers.current[key]);
        settleTimers.current[key] = setTimeout(() => {
            pending.current.delete(key);
            setDeltas((current) => {
                const copy = { ...current };
                delete copy[key];
                return copy;
            });
            const before = sessionRef.current;
            const next = settle(before, [key]);
            if (next !== before) {
                update(next);
                announce(next, before);
            }
        }, SETTLE_MS);
    };

    const flushPending = () => {
        const keys = [...pending.current];
        if (!keys.length) return sessionRef.current;
        keys.forEach((key) => clearTimeout(settleTimers.current[key]));
        pending.current.clear();
        setDeltas({});
        const before = sessionRef.current;
        const next = settle(before, keys);
        update(next);
        announce(next, before);
        return next;
    };

    const doUndo = () => {
        Object.values(settleTimers.current).forEach(clearTimeout);
        pending.current.clear();
        setDeltas({});
        update((current) => undo(current));
    };

    const left = alive(session).length;
    const places = placesSoFar(session);
    const match = session.bestOf > 1 ? matchState(session) : null;
    const lastStanding = left <= 1;
    const layout = layoutFor(session.seats.length, session.upright);
    const seatBeingEdited = session.seats.find((seat) => seat.key === seatOpen);
    const tournament = tournamentState.data?.tournament
        ? { ...tournamentState.data.tournament, serverTime: tournamentState.data.serverTime }
        : null;
    const concludeLabel = match
        ? t('life.endGameN', { n: session.games.length + 1 })
        : t('life.conclude');

    const changeHero = async (key, meta) => {
        if (!session.fromHero) return;
        const seat = sessionRef.current.seats.find((entry) => entry.key === key);
        if (!seat || (meta.hero || null) === (seat.heroFor || null)) return;
        const health = meta.hero ? await heroHealth(meta.hero, session.leaderboard.format) : null;
        update((current) => setHeroLife(current, key, meta.hero, health));
    };

    const openEnd = () => {
        flushPending();
        setEnding(true);
    };

    const content = (
        <div
            ref={root}
            className={styles.screen}
            role="dialog"
            aria-modal="true"
            aria-label={t('life.title')}
            tabIndex={-1}
        >
            <div
                className={`${styles.board} ${layout.grid ? styles.boardGrid : ''}`}
                style={{
                    gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`,
                }}
                data-count={session.seats.length}
            >
                {session.seats.map((seat, index) => (
                    <Seat
                        key={seat.key}
                        seat={seat}
                        index={index}
                        rotation={layout.rotations[index]}
                        style={
                            layout.order
                                ? {
                                      gridColumn: layout.order[index].column,
                                      gridRow: layout.order[index].row,
                                  }
                                : layout.wide?.includes(index)
                                  ? { gridColumn: '1 / -1' }
                                  : undefined
                        }
                        place={places[seat.key]}
                        delta={deltas[seat.key]}
                        onStep={(amount) => step(seat.key, amount)}
                        onOpen={() => setSeatOpen(seat.key)}
                        t={t}
                        ordinal={ordinal}
                    />
                ))}
            </div>

            <div className={styles.bar}>
                <button
                    type="button"
                    className={styles.barButton}
                    onClick={minimise}
                    aria-label={t('life.minimise')}
                >
                    <Icon name="down" size={22} />
                </button>
                <button
                    type="button"
                    className={styles.barButton}
                    onClick={doUndo}
                    disabled={!canUndo(session)}
                    aria-label={t('life.undo')}
                >
                    <Icon name="undo" size={20} />
                </button>
                <span className={styles.barInfo}>
                    {match ? (
                        <strong className="tabular">
                            {match.wins[0]}–{match.wins[1]}
                        </strong>
                    ) : null}
                    <Timer tournament={tournament} />
                    <span className="small">{t('life.leftCount', { n: left })}</span>
                </span>
                <button
                    type="button"
                    className={styles.barButton}
                    onClick={() => setMenuOpen(true)}
                    aria-label={t('life.menu')}
                >
                    <Icon name="sliders" size={20} />
                </button>
                <button
                    type="button"
                    className={`${styles.conclude} ${lastStanding ? styles.concludeReady : ''}`}
                    onClick={openEnd}
                >
                    <Icon name={lastStanding ? 'crown' : 'check'} size={18} />
                    {concludeLabel}
                </button>
            </div>

            <span className="visually-hidden" role="status" aria-atomic="true">
                {status}
            </span>

            {seatBeingEdited && (
                <SeatSheet
                    session={session}
                    seat={seatBeingEdited}
                    index={session.seats.indexOf(seatBeingEdited)}
                    recent={recent.data}
                    lastMeta={recent.data?.lastMeta}
                    suggestions={suggestions.data || {}}
                    onPlayer={(player, carried) => {
                        update((current) => {
                            let next = setPlayer(current, seatBeingEdited.key, player);
                            if (!player) {
                                return setMeta(next, seatBeingEdited.key, {});
                            }
                            // A player's last deck on this leaderboard comes with them.
                            if (carried && !Object.keys(seatBeingEdited.meta || {}).length) {
                                next = setMeta(next, seatBeingEdited.key, carried, {
                                    carried: true,
                                });
                            }
                            return next;
                        });
                        if (player && carried?.hero) {
                            changeHero(seatBeingEdited.key, carried);
                        }
                    }}
                    onMeta={(meta) => {
                        update((current) => setMeta(current, seatBeingEdited.key, meta));
                        changeHero(seatBeingEdited.key, meta);
                    }}
                    onLife={(value) => {
                        const before = flushPending();
                        const next = settle(
                            adjust(
                                remember(before),
                                seatBeingEdited.key,
                                value - seatBeingEdited.life
                            ),
                            [seatBeingEdited.key]
                        );
                        update(next);
                        announce(next, before);
                        closeSeat();
                    }}
                    onKnockOut={() => {
                        const before = flushPending();
                        const next = knockOut(remember(before), seatBeingEdited.key);
                        update(next);
                        announce(next, before);
                        closeSeat();
                    }}
                    onBackIn={() => {
                        update((current) => backIn(remember(current), seatBeingEdited.key));
                        closeSeat();
                    }}
                    onRemove={
                        !session.locked &&
                        session.shape !== '1v1' &&
                        session.seats.length > session.minSeats &&
                        removable(seatBeingEdited)
                            ? () => {
                                  update((current) => removeSeat(current, seatBeingEdited.key));
                                  closeSeat();
                              }
                            : null
                    }
                    onClose={closeSeat}
                />
            )}

            {menuOpen && (
                <Sheet open title={t('life.menu')} onClose={() => setMenuOpen(false)}>
                    <div className="stack-lg">
                        {!session.locked && session.shape !== '1v1' && (
                            <div className="stack" style={{ gap: 8 }}>
                                <span className="small" style={{ fontWeight: 700 }}>
                                    {t('life.players')}
                                </span>
                                <div className={styles.stepper}>
                                    <Button
                                        aria-label={t('life.fewerPlayers')}
                                        disabled={
                                            session.seats.length <= session.minSeats ||
                                            !session.seats.some(removable)
                                        }
                                        onClick={() =>
                                            update((current) =>
                                                setSeatCount(current, current.seats.length - 1)
                                            )
                                        }
                                    >
                                        <Icon name="minus" />
                                    </Button>
                                    <strong className="tabular">{session.seats.length}</strong>
                                    <Button
                                        aria-label={t('life.morePlayers')}
                                        disabled={session.seats.length >= session.maxSeats}
                                        onClick={() =>
                                            update((current) =>
                                                setSeatCount(current, current.seats.length + 1)
                                            )
                                        }
                                    >
                                        <Icon name="plus" />
                                    </Button>
                                </div>
                                <span className="small muted">{t('life.playersHint')}</span>
                            </div>
                        )}
                        <div className="stack" style={{ gap: 8 }}>
                            <span className="small" style={{ fontWeight: 700 }}>
                                {t('life.startingLife')}
                            </span>
                            <div className="row-wrap">
                                {[...new Set([session.life?.start ?? 20, 20, 30, 40])].map(
                                    (value) => (
                                        <Button
                                            key={value}
                                            size="small"
                                            variant={
                                                session.start === value ? 'primary' : undefined
                                            }
                                            aria-pressed={session.start === value}
                                            onClick={() =>
                                                update((current) => setStart(current, value))
                                            }
                                        >
                                            {value}
                                        </Button>
                                    )
                                )}
                            </div>
                            {session.fromHero && (
                                <span className="small muted">{t('life.heroHint')}</span>
                            )}
                        </div>
                        <Button
                            block
                            aria-pressed={session.upright}
                            onClick={() =>
                                update((current) => ({ ...current, upright: !current.upright }))
                            }
                        >
                            <Icon name="rotate" />
                            {session.upright ? t('life.faceTable') : t('life.faceMe')}
                        </Button>
                        <div className="stack">
                            <Button
                                block
                                onClick={async () => {
                                    setMenuOpen(false);
                                    if (
                                        await confirm({
                                            title: t('life.resetTitle'),
                                            body: t('life.resetBody'),
                                            confirmLabel: t('life.reset'),
                                        })
                                    ) {
                                        update((current) => resetLife(current));
                                        toast(t('life.resetDone'), {
                                            actions: [
                                                {
                                                    label: t('quick.undo'),
                                                    icon: 'undo',
                                                    onClick: () =>
                                                        update((current) => undo(current)),
                                                },
                                            ],
                                        });
                                    }
                                }}
                            >
                                <Icon name="repeat" />
                                {t('life.reset')}
                            </Button>
                            <Button
                                block
                                variant="ghost"
                                onClick={async () => {
                                    setMenuOpen(false);
                                    if (
                                        await confirm({
                                            title: t('life.discardTitle'),
                                            body: t('life.discardBody'),
                                            confirmLabel: t('life.discard'),
                                            cancelLabel: t('life.keepPlaying'),
                                            danger: true,
                                        })
                                    ) {
                                        discard();
                                    }
                                }}
                            >
                                <Icon name="trash" />
                                {t('life.discard')}
                            </Button>
                        </div>
                    </div>
                </Sheet>
            )}

            {ending && (
                <EndSheet
                    session={session}
                    onClose={() => setEnding(false)}
                    onPickSeat={(key) => {
                        setEnding(false);
                        setSeatOpen(key);
                        setReturnToEnd(true);
                    }}
                    onNextGame={(next) => {
                        update(next);
                        setEnding(false);
                    }}
                    onConclude={(prefill) => {
                        setEnding(false);
                        conclude(prefill);
                    }}
                />
            )}
        </div>
    );

    return createPortal(content, document.body);
};

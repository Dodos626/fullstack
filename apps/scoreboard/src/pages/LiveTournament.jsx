import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import styles from './LiveTournament.module.css';
import { Badge, Loadable, Section } from '../components/ui';
import { Icon, Medal } from '../components/Icon';
import { useApi } from '../hooks/useApi';
import { useCountdown } from '../hooks/useCountdown';
import { useWakeLock } from '../hooks/useWakeLock';
import { useI18n } from '../i18n/I18nContext';

const PAGE_SIZE = 8;
const PAGE_MS = 10000;
const IDLE_MS = 3000;
const WARNING_MS = 5 * 60 * 1000;

const QrCode = ({ url, size }) => {
    const [src, setSrc] = useState(null);

    useEffect(() => {
        let cancelled = false;
        QRCode.toDataURL(url, { margin: 1, width: size * 2 })
            .then((value) => !cancelled && setSrc(value))
            .catch(() => !cancelled && setSrc(null));
        return () => {
            cancelled = true;
        };
    }, [url, size]);

    return src ? <img src={src} alt="" width={size} height={size} /> : null;
};

// Short names for a TV: first name, plus a last-name initial when two entrants share it.
const useShortNames = (data) =>
    useMemo(() => {
        const players = new Map();
        for (const entry of data?.entrants || []) {
            players.set(entry.id, entry);
        }
        for (const round of data?.rounds || []) {
            for (const game of round.games) {
                for (const part of game.participants) {
                    if (part.player && !players.has(part.playerId)) {
                        players.set(part.playerId, part.player);
                    }
                }
            }
        }
        const first = (player) =>
            player.firstName || (player.displayName || player.username || '').split(/\s+/)[0];
        const counts = new Map();
        for (const player of players.values()) {
            counts.set(first(player), (counts.get(first(player)) || 0) + 1);
        }
        return (player) => {
            if (!player) {
                return '';
            }
            const name = first(player);
            return counts.get(name) > 1 && player.lastName
                ? `${name} ${[...player.lastName][0]}.`
                : name;
        };
    }, [data]);

const resultSignature = (game) =>
    `${game.status}|${game.participants
        .map(
            (part) =>
                `${part.playerId}:${part.result ?? ''}:${part.placement ?? ''}:${part.score ?? ''}`
        )
        .join(',')}`;

const signatures = (data) => {
    const map = new Map();
    for (const round of data.rounds) {
        for (const game of round.games) {
            map.set(game.id, resultSignature(game));
        }
    }
    return map;
};

// "Round 2 of 3", "Top 8", "Final" for structured events; "Round 2" otherwise.
const roundLabel = (round, data, t) => {
    if (!round) return t('tournament.rounds');
    const structure = data.structure;
    if (round.phase === 'cut') {
        const size = round.games.reduce((sum, game) => sum + game.participants.length, 0);
        return round.games.length === 1
            ? t('structure.final')
            : t('structure.playoff', { n: size });
    }
    if (!structure || structure.structure === 'manual') {
        return t('tournament.round', { n: round.round });
    }
    return t('structure.swissRound', {
        n: round.round,
        total: structure.rounds || structure.recommended.rounds,
    });
};

const TableCard = ({ game, shortName, flash }) => {
    const { t } = useI18n();
    const done = game.status === 'completed';
    const parts = [...game.participants].sort((a, b) =>
        done
            ? (a.placement ?? 99) - (b.placement ?? 99)
            : (a.meta?.seat ?? 99) - (b.meta?.seat ?? 99)
    );
    const isVersus = game.shape === '1v1' && parts.length === 2;
    const winner = parts.find((part) => part.result === 'win');
    const draw = done && parts.every((part) => part.result === 'draw');
    const ordered = isVersus ? game.participants : parts;

    let result = null;
    if (done && isVersus) {
        const [a, b] = game.participants;
        const hasScore = a.score !== null && a.score !== undefined;
        result = draw
            ? t('tv.draw')
            : hasScore
              ? `${shortName(winner?.player)} ${Math.max(a.score, b.score)}–${Math.min(a.score, b.score)}`
              : t('tv.won', { name: shortName(winner?.player) });
    } else if (done && game.shape === 'coop') {
        result = winner ? t('game.groupWon') : t('game.groupLost');
    } else if (done && winner) {
        result = t('tv.won', { name: shortName(winner.player) });
    } else if (draw) {
        result = t('tv.draw');
    }

    return (
        <Link
            to={`/games/${game.id}`}
            className={`${styles.table} ${done ? styles.tableDone : ''} ${flash ? styles.flash : ''}`}
        >
            <span className={styles.tableNumber}>
                <span className={styles.tableLabel}>{t('tv.table')}</span>
                {game.tableNumber ?? '·'}
            </span>
            <span className={styles.tableBody}>
                {isVersus ? (
                    <span className={styles.names}>
                        <span className={ordered[0].result === 'win' ? styles.winner : ''}>
                            {shortName(ordered[0].player)}
                        </span>
                        <span className={styles.vs}>{t('game.vs')}</span>
                        <span className={ordered[1].result === 'win' ? styles.winner : ''}>
                            {shortName(ordered[1].player)}
                        </span>
                    </span>
                ) : (
                    <span className={styles.pod}>
                        {ordered.map((part) => (
                            <span
                                key={part.playerId}
                                className={part.result === 'win' ? styles.winner : ''}
                            >
                                {done && part.placement && game.shape !== 'coop' ? (
                                    <span className={styles.place}>{part.placement}</span>
                                ) : (
                                    !done &&
                                    part.meta?.seat && (
                                        <span className={styles.place}>{part.meta.seat}</span>
                                    )
                                )}
                                {shortName(part.player)}
                            </span>
                        ))}
                    </span>
                )}
                <span className={styles.status}>
                    {result ? (
                        <strong className={styles.result}>{result}</strong>
                    ) : (
                        <>
                            <span className={styles.dot} aria-hidden="true" />
                            {t('tv.pending')}
                        </>
                    )}
                </span>
            </span>
        </Link>
    );
};

const TvTimer = ({ tournament, serverTime }) => {
    const { t } = useI18n();
    const countdown = useCountdown(tournament.roundEndsAt, serverTime);

    if (!countdown) {
        return null;
    }

    const tone = countdown.expired
        ? styles.timerDanger
        : countdown.remaining <= WARNING_MS
          ? styles.timerWarning
          : '';

    return (
        <div className={`${styles.timer} ${tone}`} role="timer">
            <span className={styles.timerLabel}>
                {t('tournament.round', { n: tournament.currentRound })} ·{' '}
                {countdown.expired ? t('tournament.timeUp') : t('tournament.timeLeft')}
            </span>
            <span className={styles.timerValue}>{countdown.text}</span>
        </div>
    );
};

const StandingsBoard = ({ rows, paged, shortName, pods }) => {
    const { t } = useI18n();
    const [tick, setTick] = useState(0);
    const visible = rows.filter((row) => !row.dropped || row.games);
    const pages = paged ? Math.max(1, Math.ceil(visible.length / PAGE_SIZE)) : 1;

    useEffect(() => {
        if (pages <= 1) {
            return undefined;
        }
        const timer = setInterval(() => setTick((value) => value + 1), PAGE_MS);
        return () => clearInterval(timer);
    }, [pages]);

    const page = tick % pages;
    const shown = paged ? visible.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE) : visible;

    if (!visible.length) {
        return <p className="muted">{t('tournament.noTables')}</p>;
    }

    return (
        <div className={styles.standings}>
            <ol key={page} className={styles.standingsList}>
                {shown.map((row, index) => {
                    const rank = row.rank ?? page * PAGE_SIZE + index + 1;
                    return (
                        <li key={row.playerId} className={styles.standingRow}>
                            <Medal rank={rank} size={36} />
                            <span className={styles.standingName}>
                                {paged ? shortName(row.player) : row.player?.displayName}
                            </span>
                            <span className={styles.record}>
                                {pods
                                    ? t('structure.podRecord', {
                                          wins: row.wins ?? 0,
                                          games: row.games ?? 0,
                                      })
                                    : `${row.wins ?? 0}–${row.losses ?? 0}–${row.draws ?? 0}`}
                            </span>
                            <strong className={styles.points}>{row.points ?? 0}</strong>
                        </li>
                    );
                })}
            </ol>
            {pages > 1 && (
                <div className={styles.pager}>
                    <span>
                        {t('tv.page', {
                            from: page * PAGE_SIZE + 1,
                            to: Math.min((page + 1) * PAGE_SIZE, visible.length),
                            n: visible.length,
                        })}
                    </span>
                    <span className={styles.pagerDots} aria-hidden="true">
                        {Array.from({ length: pages }, (_, index) => (
                            <span key={index} className={index === page ? styles.pagerOn : ''} />
                        ))}
                    </span>
                </div>
            )}
        </div>
    );
};

// Hides the cursor after a few seconds without mouse movement.
const useIdle = (enabled) => {
    const [idle, setIdle] = useState(false);

    useEffect(() => {
        if (!enabled) {
            return undefined;
        }
        let timer = setTimeout(() => setIdle(true), IDLE_MS);
        const wake = () => {
            setIdle(false);
            clearTimeout(timer);
            timer = setTimeout(() => setIdle(true), IDLE_MS);
        };
        window.addEventListener('mousemove', wake);
        window.addEventListener('pointerdown', wake);
        window.addEventListener('keydown', wake);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('mousemove', wake);
            window.removeEventListener('pointerdown', wake);
            window.removeEventListener('keydown', wake);
        };
    }, [enabled]);

    return enabled && idle;
};

// Live view for phones at the venue, and a TV mode (?tv=1) to read across the room.
// Polls every 10 seconds.
export const LiveTournament = () => {
    const { id } = useParams();
    const { t } = useI18n();
    const [params, setParams] = useSearchParams();
    const tv = params.get('tv') === '1';
    const state = useApi(`/scoreboard/tournaments/${id}`, null, { interval: 10000 });
    const followUrl = `${window.location.origin}/tournaments/${id}`;
    const shortName = useShortNames(state.data);
    const idle = useIdle(tv);
    useWakeLock(true);

    // Tables whose result changed since the previous poll get a short highlight.
    const [seen, setSeen] = useState({ data: null, sigs: null, changed: new Set() });
    if (state.data && state.data !== seen.data) {
        const sigs = signatures(state.data);
        const changed = new Set();
        if (seen.sigs) {
            for (const [gameId, sig] of sigs) {
                if (seen.sigs.has(gameId) && seen.sigs.get(gameId) !== sig) {
                    changed.add(gameId);
                }
            }
        }
        setSeen({ data: state.data, sigs, changed });
    }

    const enterTv = () => {
        document.documentElement.requestFullscreen?.().catch(() => {});
        setParams({ tv: '1' }, { replace: true });
    };

    const exitTv = () => {
        if (document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => {});
        }
        setParams({}, { replace: true });
    };

    return (
        <div className={`${styles.live} ${tv ? styles.tv : ''} ${idle ? styles.idle : ''}`}>
            <Loadable state={state}>
                {(data) => {
                    const { tournament, leaderboard } = data;
                    const round =
                        data.rounds.find((entry) => entry.round === tournament.currentRound) ||
                        data.rounds.at(-1);
                    const games = [...(round?.games || [])].sort(
                        (a, b) => (a.tableNumber ?? 99) - (b.tableNumber ?? 99)
                    );

                    return (
                        <div className={styles.page}>
                            <header className={styles.header}>
                                <div className={styles.titleBlock}>
                                    {!tv && (
                                        <Link
                                            to={`/tournaments/${id}`}
                                            className={`small muted row ${styles.back}`}
                                        >
                                            <Icon name="back" size={16} />
                                            {leaderboard.name}
                                        </Link>
                                    )}
                                    <h1 className={styles.title}>{tournament.name}</h1>
                                    <div className={styles.subtitle}>
                                        <Badge live={tournament.status === 'live'}>
                                            {t(`tournament.status.${tournament.status}`)}
                                        </Badge>
                                        {tv && <span>{leaderboard.name}</span>}
                                        {tournament.currentRound > 0 && (
                                            <strong>{roundLabel(round, data, t)}</strong>
                                        )}
                                    </div>
                                </div>
                                {tv ? (
                                    <div className={styles.tvAside}>
                                        <div className={styles.qr}>
                                            <QrCode url={followUrl} size={200} />
                                            <span>{t('tv.scan')}</span>
                                        </div>
                                        <button
                                            type="button"
                                            className={`${styles.tvButton} ${styles.exit}`}
                                            onClick={exitTv}
                                        >
                                            <Icon name="minimize" size={18} />
                                            {t('tv.exit')}
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        className={styles.tvButton}
                                        onClick={enterTv}
                                    >
                                        <Icon name="maximize" size={18} />
                                        {t('tv.enter')}
                                    </button>
                                )}
                            </header>

                            {tournament.status === 'live' && (
                                <TvTimer tournament={tournament} serverTime={data.serverTime} />
                            )}

                            <div className={styles.grid}>
                                <Section title={roundLabel(round, data, t)}>
                                    {games.length ? (
                                        <div className={styles.tables}>
                                            {games.map((game) => (
                                                <TableCard
                                                    key={game.id}
                                                    game={game}
                                                    shortName={shortName}
                                                    flash={seen.changed.has(game.id)}
                                                />
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="muted">{t('tournament.noTables')}</p>
                                    )}
                                    {round?.byes?.length > 0 && (
                                        <p className={styles.byes}>
                                            {t('structure.byeFor', {
                                                names: round.byes
                                                    .map((playerId) =>
                                                        shortName(
                                                            data.entrants.find(
                                                                (entry) => entry.id === playerId
                                                            )
                                                        )
                                                    )
                                                    .join(', '),
                                            })}
                                        </p>
                                    )}
                                </Section>
                                <aside className={styles.side}>
                                    <Section title={t('tournament.standings')}>
                                        <StandingsBoard
                                            pods={data.structure?.structure === 'pods'}
                                            rows={data.standings}
                                            paged={tv}
                                            shortName={shortName}
                                        />
                                    </Section>
                                    {!tv && (
                                        <div className={styles.qr}>
                                            <QrCode url={followUrl} size={132} />
                                            <span>{t('tournament.liveHint')}</span>
                                        </div>
                                    )}
                                </aside>
                            </div>
                        </div>
                    );
                }}
            </Loadable>
        </div>
    );
};

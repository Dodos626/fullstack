import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import styles from './LiveTournament.module.css';
import { Badge, Loadable, Section } from '../components/ui';
import { Icon, Medal } from '../components/Icon';
import { Bracket, StageFlow } from '../components/Bracket';
import { useApi } from '../hooks/useApi';
import { useCountdown } from '../hooks/useCountdown';
import { useWakeLock } from '../hooks/useWakeLock';
import { useI18n } from '../i18n/I18nContext';
import { roundTitle } from '../games/tournament';
import { useTitle } from '../hooks/useTitle';

const PAGE_SIZE = 8;
const PAGE_MS = 10000;
const IDLE_MS = 3000;
const WARNING_MS = 5 * 60 * 1000;
// From this many tables on, the TV keeps "Find your table" in rotation all round.
const MANY_TABLES = 6;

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

// One shared clock for the TV's rotating pages.
const useTick = (enabled) => {
    const [tick, setTick] = useState(0);

    useEffect(() => {
        if (!enabled) {
            return undefined;
        }
        const timer = setInterval(() => setTick((value) => value + 1), PAGE_MS);
        return () => clearInterval(timer);
    }, [enabled]);

    return tick;
};

// How many grid items fit in the box: rows that fit its height times the grid's columns.
// Measured from the rendered items, so 0 (show everything) until the first layout.
const useFit = (enabled, signature) => {
    const ref = useRef(null);
    const [fit, setFit] = useState({ rows: 0, columns: 1 });

    useLayoutEffect(() => {
        const box = ref.current;
        if (!enabled || !box) {
            return undefined;
        }
        const measure = () => {
            const grid = box.firstElementChild;
            const items = grid ? [...grid.children] : [];
            if (!items.length) {
                return;
            }
            const style = getComputedStyle(grid);
            const columns = style.gridTemplateColumns.split(' ').filter(Boolean).length || 1;
            const gap = parseFloat(style.rowGap) || 0;
            const height = Math.max(...items.map((item) => item.offsetHeight));
            const rows = Math.max(1, Math.floor((box.clientHeight + gap) / (height + gap)));
            setFit((old) =>
                old.rows === rows && old.columns === columns ? old : { rows, columns }
            );
        };
        // Card heights settle once web fonts load, so watch the grid as well as the box.
        const observer = new ResizeObserver(measure);
        observer.observe(box);
        if (box.firstElementChild) {
            observer.observe(box.firstElementChild);
        }
        document.fonts?.ready.then(measure);
        return () => observer.disconnect();
    }, [enabled, signature]);

    return [ref, enabled ? fit : { rows: 0, columns: 1 }];
};

// Shrinks its content (never enlarges it) so it fits the box, e.g. a wide top-cut bracket.
// With `fillWidth` the content keeps the box's full width and only its height is fitted.
const ScaleToFit = ({ fillWidth, children }) => {
    const boxRef = useRef(null);
    const innerRef = useRef(null);
    const [scale, setScale] = useState(1);

    useLayoutEffect(() => {
        const box = boxRef.current;
        const inner = innerRef.current;
        if (!box || !inner) {
            return undefined;
        }
        const measure = () => {
            const next = Math.min(
                1,
                fillWidth ? 1 : box.clientWidth / inner.scrollWidth,
                box.clientHeight / inner.scrollHeight
            );
            setScale((old) => (Math.abs(old - next) < 0.01 ? old : next));
        };
        const observer = new ResizeObserver(measure);
        observer.observe(box);
        observer.observe(inner);
        document.fonts?.ready.then(measure);
        return () => observer.disconnect();
    }, [fillWidth]);

    return (
        <div ref={boxRef} className={styles.fill}>
            <div
                ref={innerRef}
                className={styles.scaled}
                style={{
                    transform: `scale(${scale})`,
                    width: fillWidth ? `${100 / scale}%` : undefined,
                }}
            >
                {children}
            </div>
        </div>
    );
};

const paginate = (items, size) =>
    size > 0 && items.length > size
        ? Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
              items.slice(index * size, (index + 1) * size)
          )
        : [items];

const PageDots = ({ count, current, label }) =>
    count > 1 ? (
        <span className={styles.pager}>
            {label && <span>{label}</span>}
            <span className={styles.pagerDots} aria-hidden="true">
                {Array.from({ length: count }, (_, index) => (
                    <span key={index} className={index === current ? styles.pagerOn : ''} />
                ))}
            </span>
        </span>
    ) : null;

const TableCard = ({ game, shortName, flash, late }) => {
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
            className={[
                styles.table,
                done && styles.tableDone,
                flash && styles.flash,
                late && !done && styles.tableLate,
            ]
                .filter(Boolean)
                .join(' ')}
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
                <span className={`${styles.status} ${late && !done ? styles.statusLate : ''}`}>
                    {result ? (
                        <strong className={styles.result}>{result}</strong>
                    ) : (
                        <>
                            <span className={styles.dot} aria-hidden="true" />
                            {late ? t('tv.overTime') : t('tv.pending')}
                        </>
                    )}
                </span>
            </span>
        </Link>
    );
};

const TvTimer = ({ tournament, countdown, playing }) => {
    const { t } = useI18n();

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
            {countdown.expired && playing > 0 && (
                <strong className={styles.stillPlaying} role="status">
                    {t('tv.stillPlaying', { n: playing })}
                </strong>
            )}
            <span className={styles.timerValue}>{countdown.text}</span>
        </div>
    );
};

const StandingsList = ({ rows, offset = 0, tv, shortName, pods }) => {
    const { t } = useI18n();
    return (
        <ol key={offset} className={styles.standingsList}>
            {rows.map((row, index) => {
                const rank = row.rank ?? offset + index + 1;
                return (
                    <li key={row.playerId} className={styles.standingRow}>
                        <Medal rank={rank} size={36} />
                        <span className={styles.standingName}>
                            {tv ? shortName(row.player) : row.player?.displayName}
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
    );
};

// Alphabetical player → table (and seat) list, so people find where to sit.
const SeatList = ({ rows, offset = 0 }) => {
    const { t } = useI18n();
    return (
        <ol
            key={offset}
            className={styles.seatList}
            style={{ '--seat-rows': Math.ceil(rows.length / 2) }}
        >
            {rows.map((row) => (
                <li key={row.id} className={styles.seatRow}>
                    <span className={styles.seatName}>{row.name}</span>
                    {row.bye ? (
                        <span className={styles.seatBye}>{t('tv.bye')}</span>
                    ) : (
                        <span className={styles.seatWhere}>
                            {row.seat && (
                                <span className={styles.seatSeat}>
                                    {t('tv.seat', { n: row.seat })}
                                </span>
                            )}
                            <span className={styles.seatTable}>
                                <span className={styles.tableLabel}>{t('tv.table')}</span>
                                {row.table ?? '·'}
                            </span>
                        </span>
                    )}
                </li>
            ))}
        </ol>
    );
};

const DraftSeating = ({ pods, name }) => {
    const { t } = useI18n();
    return (
        <div className={styles.draft}>
            <div className={styles.draftPods}>
                {pods.map((pod, index) => (
                    <div key={index} className={styles.draftPod}>
                        <strong>{t('structure.draftPod', { n: index + 1 })}</strong>
                        <ol>
                            {pod.map((id, seat) => (
                                <li key={id}>
                                    <span className={styles.draftSeat}>{seat + 1}</span>
                                    <span className={styles.seatName}>{name(id)}</span>
                                </li>
                            ))}
                        </ol>
                    </div>
                ))}
            </div>
            <p className={styles.hint}>{t('structure.draftSeatingHint')}</p>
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

// The body under the header: timer, stage flow, the current round (tables, bracket or
// draft seating) and a side column. On the TV everything fits one screen and long lists
// rotate page by page.
const LiveBoard = ({ data, tv, shortName, changed }) => {
    const { t, language } = useI18n();
    const { tournament } = data;
    const tick = useTick(tv);
    const countdown = useCountdown(tournament.roundEndsAt, data.serverTime);
    const round =
        data.rounds.find((entry) => entry.round === tournament.currentRound) || data.rounds.at(-1);
    const games = [...(round?.games || [])].sort(
        (a, b) => (a.tableNumber ?? 99) - (b.tableNumber ?? 99)
    );
    const playing = games.filter((game) => game.status !== 'completed').length;
    const started = games.some((game) => game.status === 'completed');
    const late = tournament.status === 'live' && Boolean(countdown?.expired);
    const auto = data.structure?.structure && data.structure.structure !== 'manual';
    const pods = ['pods', 'tables'].includes(data.structure?.structure);
    const cutRound = round?.phase === 'cut' && Boolean(data.bracket);
    const draftPods = data.structure?.draftPods;
    const showDraft =
        draftPods?.length > 0 &&
        tournament.status !== 'finished' &&
        (!data.rounds.length || (round?.round === 1 && !started));

    const entrant = (id) => data.entrants.find((entry) => entry.id === id);
    const nameOf = (player) => (tv ? shortName(player) : player?.displayName || '');

    const seats = [
        ...games.flatMap((game) =>
            game.participants.map((part) => ({
                id: part.playerId,
                player: part.player || entrant(part.playerId),
                table: game.tableNumber,
                seat: game.shape === '1v1' ? null : part.meta?.seat,
            }))
        ),
        ...(round?.byes || []).map((playerId) => ({
            id: playerId,
            player: entrant(playerId),
            bye: true,
        })),
    ]
        .map((row) => ({ ...row, name: nameOf(row.player) }))
        .sort((a, b) => a.name.localeCompare(b.name, language));

    const showSeats =
        round && tournament.status === 'live' && (!started || (tv && games.length >= MANY_TABLES));
    const standings = data.standings.filter((row) => !row.dropped || row.games);
    const hasStandings = data.standings.some((row) => row.games > 0);

    // Main column: tables paged to fit the screen.
    const [tablesRef, tablesFit] = useFit(
        tv && !cutRound && !showDraft,
        `${games.length}|${round?.round}`
    );
    const tableSize = tablesFit.rows * tablesFit.columns;
    const tablePages = paginate(games, tableSize);
    const tablePage = tick % tablePages.length;

    // Side column: "Find your table" (two columns) and standings take turns, page by page.
    // Their rows share one height, so one measurement serves both.
    const [sideRef, sideFit] = useFit(tv, `${seats.length}|${standings.length}|${showSeats}`);
    const sideSize = sideFit.rows || PAGE_SIZE;
    const seatSize = sideSize * 2;
    const slides = [
        ...(showSeats
            ? paginate(seats, seatSize).map((rows, index) => ({
                  kind: 'seats',
                  rows,
                  offset: index * seatSize,
                  total: seats.length,
              }))
            : []),
        ...(hasStandings || !showSeats
            ? paginate(standings, sideSize).map((rows, index) => ({
                  kind: 'standings',
                  rows,
                  offset: index * sideSize,
                  total: standings.length,
              }))
            : []),
    ];
    const slide = slides[tick % slides.length];

    const byes = round?.byes?.length > 0 && (
        <p className={styles.byes}>
            {t('structure.byeFor', {
                names: round.byes.map((playerId) => nameOf(entrant(playerId))).join(', '),
            })}
        </p>
    );

    const tableGrid = (list, page = 0) => (
        <div key={page} className={styles.tables}>
            {list.map((game) => (
                <TableCard
                    key={game.id}
                    game={game}
                    shortName={shortName}
                    flash={changed.has(game.id)}
                    late={late}
                />
            ))}
        </div>
    );

    const pageLabel = (from, count, total) =>
        t('tv.page', { from: from + 1, to: from + count, n: total });

    const timer = tournament.status === 'live' && (
        <TvTimer tournament={tournament} countdown={countdown} playing={playing} />
    );
    const flow = auto && tournament.status !== 'draft' && (
        <StageFlow
            bracket={data.bracket}
            structure={data.structure}
            status={tournament.status}
            currentRound={tournament.currentRound}
            tv={tv}
        />
    );

    if (tv) {
        const fromTable = tablePage * tableSize;
        return (
            <>
                {timer}
                {flow}
                <div className={`${styles.grid} ${cutRound ? styles.gridWide : ''}`}>
                    <div className={styles.panel}>
                        {showDraft ? (
                            <Section title={t('structure.draftSeating')}>
                                <ScaleToFit fillWidth>
                                    <DraftSeating
                                        pods={draftPods}
                                        name={(id) => shortName(entrant(id))}
                                    />
                                </ScaleToFit>
                            </Section>
                        ) : cutRound ? (
                            <Section title={roundTitle(round, data, t)}>
                                <ScaleToFit>
                                    <Bracket
                                        bracket={data.bracket}
                                        entrants={data.entrants}
                                        nameOf={(id) => shortName(entrant(id))}
                                        tv
                                    />
                                </ScaleToFit>
                            </Section>
                        ) : (
                            <Section
                                title={roundTitle(round, data, t)}
                                action={
                                    <PageDots
                                        count={tablePages.length}
                                        current={tablePage}
                                        label={pageLabel(
                                            fromTable,
                                            tablePages[tablePage].length,
                                            games.length
                                        )}
                                    />
                                }
                            >
                                <div className={styles.fillColumn}>
                                    {games.length ? (
                                        <div ref={tablesRef} className={styles.fill}>
                                            {tableGrid(tablePages[tablePage], tablePage)}
                                        </div>
                                    ) : (
                                        <p className="muted">{t('tournament.noTables')}</p>
                                    )}
                                    {byes}
                                </div>
                            </Section>
                        )}
                    </div>
                    <aside className={styles.panel}>
                        <Section
                            title={
                                slide.kind === 'seats'
                                    ? t('tv.findSeat')
                                    : t('tournament.standings')
                            }
                            action={
                                <PageDots count={slides.length} current={tick % slides.length} />
                            }
                        >
                            <div className={styles.fillColumn}>
                                <div ref={sideRef} className={styles.fill}>
                                    {slide.kind === 'seats' ? (
                                        <SeatList rows={slide.rows} offset={slide.offset} />
                                    ) : slide.rows.length ? (
                                        <StandingsList
                                            rows={slide.rows}
                                            offset={slide.offset}
                                            tv
                                            shortName={shortName}
                                            pods={pods}
                                        />
                                    ) : (
                                        <p className="muted">{t('tournament.noTables')}</p>
                                    )}
                                </div>
                                {slide.total > slide.rows.length && (
                                    <span className={styles.pager}>
                                        {pageLabel(slide.offset, slide.rows.length, slide.total)}
                                    </span>
                                )}
                            </div>
                        </Section>
                    </aside>
                </div>
            </>
        );
    }

    return (
        <>
            {timer}
            {flow}
            <div className={styles.grid}>
                <div className={styles.side}>
                    {showDraft && (
                        <Section title={t('structure.draftSeating')}>
                            <DraftSeating
                                pods={draftPods}
                                name={(id) => entrant(id)?.displayName || '?'}
                            />
                        </Section>
                    )}
                    {showSeats && (
                        <Section title={t('tv.findSeat')}>
                            <SeatList rows={seats} />
                        </Section>
                    )}
                    <Section title={roundTitle(round, data, t)}>
                        {games.length ? (
                            tableGrid(games)
                        ) : (
                            <p className="muted">{t('tournament.noTables')}</p>
                        )}
                        {byes}
                    </Section>
                    {cutRound && (
                        <Section title={t('bracket.title')}>
                            <Bracket bracket={data.bracket} entrants={data.entrants} />
                        </Section>
                    )}
                </div>
                <aside className={styles.side}>
                    <Section title={t('tournament.standings')}>
                        {standings.length ? (
                            <StandingsList rows={standings} shortName={shortName} pods={pods} />
                        ) : (
                            <p className="muted">{t('tournament.noTables')}</p>
                        )}
                    </Section>
                </aside>
            </div>
        </>
    );
};

// Live view for phones at the venue, and a TV mode (?tv=1) to read across the room.
// Polls every 10 seconds.
export const LiveTournament = () => {
    const { id } = useParams();
    const { t } = useI18n();
    const [params, setParams] = useSearchParams();
    const tv = params.get('tv') === '1';
    const state = useApi(`/scoreboard/tournaments/${id}`, null, { interval: 10000 });
    useTitle(state.data?.tournament.name || '');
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
                                            <strong>{roundTitle(round, data, t)}</strong>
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

                            <LiveBoard
                                data={data}
                                tv={tv}
                                shortName={shortName}
                                changed={seen.changed}
                            />

                            {!tv && (
                                <div className={styles.qr}>
                                    <QrCode url={followUrl} size={132} />
                                    <span>{t('tournament.liveHint')}</span>
                                </div>
                            )}
                        </div>
                    );
                }}
            </Loadable>
        </div>
    );
};

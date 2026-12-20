import { createContext, useContext, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './LeaderboardStats.module.css';
import { Avatar, Button, Chip, ChipRow, Empty, Section, Segmented } from './ui';
import { MetaValue } from './MetaValue';
import { useI18n } from '../i18n/I18nContext';
import { useSearchParam } from '../hooks/useSearchParam';

const MIN_GAMES = [1, 3, 5, 10];

const signed = (value) => (value > 0 ? `+${value}` : String(value));

// One "More statistics" switch for the whole Stats tab instead of one per row.
const Detailed = createContext(false);

const ValueLabel = ({ field, value }) => {
    if (field?.key === 'colors' || field?.key === 'identity') {
        const colors = value.split('');
        return (
            <span className="row" style={{ gap: 6 }}>
                <MetaValue field={{ key: 'colors' }} value={colors} />
                <span>{value}</span>
            </span>
        );
    }
    return <MetaValue field={field} value={value} />;
};

// One value (commander, hero, faction, seat…): record, a win-rate bar with a marker at
// the even-table rate, and the details that game records.
const ValueRow = ({ entry, field, title }) => {
    const { t } = useI18n();
    const detailed = useContext(Detailed);
    const expected = entry.expectedWinRate;
    return (
        <li className={styles.row}>
            <div className={styles.rowHead}>
                <strong className={styles.rowName}>
                    {title || <ValueLabel field={field} value={entry.value} />}
                </strong>
                <span className={styles.rate}>{entry.winRate}%</span>
            </div>
            <div
                className={styles.track}
                role="img"
                aria-label={`${t('breakdown.winRate')} ${entry.winRate}%${expected !== null ? `, ${t('breakdown.edgeShort')} ${expected}%` : ''}`}
            >
                <span
                    className={`${styles.fill} ${entry.edge > 0 ? styles.fillUp : entry.edge < 0 ? styles.fillDown : ''}`}
                    style={{ width: `${Math.max(entry.winRate, 1.5)}%` }}
                />
                {expected !== null && (
                    <span className={styles.marker} style={{ left: `${expected}%` }} />
                )}
            </div>
            <div className={styles.meta}>
                <span className="tabular">{t('decks.winsN', { n: entry.wins })}</span>
                <span>{t('breakdown.gamesN', { n: entry.games })}</span>
                {entry.games < 3 && (
                    <span title={t('decks.smallSampleNote')}>{t('decks.fewGames')}</span>
                )}
            </div>
            {detailed && (
                <div className={styles.meta}>
                    <span>
                        {entry.wins}–{entry.losses}–{entry.draws || 0}
                    </span>
                    {entry.edge !== null && (
                        <span
                            className={`tabular ${entry.edge > 0 ? styles.up : entry.edge < 0 ? styles.down : ''}`}
                        >
                            {signed(entry.edge)} {t('breakdown.edgeShort')}
                        </span>
                    )}
                    {entry.averagePlacement !== null && (
                        <span>{t('breakdown.avgPlace', { n: entry.averagePlacement })}</span>
                    )}
                    {entry.averageScore !== null && (
                        <span>{t('breakdown.avgScore', { n: entry.averageScore })}</span>
                    )}
                    {entry.players > 1 && (
                        <span>{t('breakdown.playersN', { n: entry.players })}</span>
                    )}
                </div>
            )}
        </li>
    );
};

const Filters = ({ sort, setSort, minGames, setMinGames, showEdge }) => {
    const { t } = useI18n();
    return (
        <div className={styles.filters}>
            <Segmented
                label={t('breakdown.sort')}
                value={sort}
                onChange={setSort}
                options={[
                    { value: 'wins', label: t('quick.wins') },
                    { value: 'games', label: t('breakdown.sortGames') },
                    { value: 'win', label: t('breakdown.sortWin') },
                    ...(showEdge ? [{ value: 'edge', label: t('breakdown.sortEdge') }] : []),
                ]}
            />
            <div className={styles.minGames}>
                <span className="small muted">{t('breakdown.minGames')}</span>
                <Segmented
                    label={t('breakdown.minGames')}
                    value={minGames}
                    onChange={setMinGames}
                    options={MIN_GAMES.map((n) => ({ value: n, label: `${n}+` }))}
                />
            </div>
        </div>
    );
};

const sorters = {
    wins: (a, b) => b.wins - a.wins || b.winRate - a.winRate || b.games - a.games,
    games: (a, b) => b.games - a.games || b.winRate - a.winRate,
    win: (a, b) => b.winRate - a.winRate || b.games - a.games,
    edge: (a, b) => (b.edge ?? 0) - (a.edge ?? 0) || b.games - a.games,
};

const ValueList = ({ list, field, hint, casual = false }) => {
    const { t } = useI18n();
    const [sort, setSort] = useState(casual ? 'wins' : 'games');
    const [minGames, setMinGames] = useState(1);
    const shown = useMemo(
        () => list.filter((entry) => entry.games >= minGames).sort(sorters[sort]),
        [list, minGames, sort]
    );
    const showEdge = list.some((entry) => entry.edge !== null);
    return (
        <div className="stack">
            <Filters
                sort={sort}
                setSort={setSort}
                minGames={minGames}
                setMinGames={setMinGames}
                showEdge={showEdge}
            />
            {shown.length ? (
                <ol className={styles.list}>
                    {shown.map((entry) => (
                        <ValueRow key={entry.value} entry={entry} field={field} />
                    ))}
                </ol>
            ) : (
                <Empty>{t('breakdown.noData')}</Empty>
            )}
            {showEdge && (
                <p className="small muted">
                    <span className={styles.legendMarker} aria-hidden="true" />{' '}
                    {hint || t('breakdown.edgeHint')}
                </p>
            )}
        </div>
    );
};

// Value vs value records (1v1): pick a deck/hero/colour identity and see each opponent.
const Matchups = ({ matchups, fields }) => {
    const { t, label } = useI18n();
    const keys = Object.keys(matchups);
    const [key, setKey] = useState(keys[0]);
    const list = matchups[key] || matchups[keys[0]] || [];
    const field =
        key === 'colors'
            ? { key: 'identity' }
            : fields.find((entry) => entry.key === (key || keys[0]));
    const values = [...new Set(list.map((entry) => entry.value))];
    const [picked, setPicked] = useState(null);
    const value = values.includes(picked) ? picked : values[0];
    const rows = list.filter((entry) => entry.value === value).sort(sorters.games);

    if (!keys.length) return <Empty>{t('breakdown.noData')}</Empty>;

    return (
        <div className="stack">
            {keys.length > 1 && (
                <Segmented
                    label={t('breakdown.matchups')}
                    value={key}
                    onChange={(next) => {
                        setKey(next);
                        setPicked(null);
                    }}
                    options={keys.map((entry) => ({
                        value: entry,
                        label:
                            entry === 'colors'
                                ? t('breakdown.identity')
                                : label(fields.find((item) => item.key === entry)?.label) || entry,
                    }))}
                />
            )}
            <p className="small muted">{t('breakdown.pickMatchup')}</p>
            <ChipRow>
                {values.map((entry) => (
                    <Chip
                        key={entry}
                        active={entry === value}
                        aria-pressed={entry === value}
                        onClick={() => setPicked(entry)}
                    >
                        <ValueLabel field={field} value={entry} />
                    </Chip>
                ))}
            </ChipRow>
            <ol className={styles.list}>
                {rows.map((entry) => (
                    <ValueRow
                        key={entry.opponent}
                        field={field}
                        entry={{
                            ...entry,
                            expectedWinRate: 50,
                            edge: Math.round((entry.winRate - 50) * 10) / 10,
                            averagePlacement: null,
                            averageScore: null,
                            players: 0,
                        }}
                        title={
                            <span className="row" style={{ gap: 6 }}>
                                <span className="muted small">{t('breakdown.vs')}</span>
                                <ValueLabel field={field} value={entry.opponent} />
                            </span>
                        }
                    />
                ))}
            </ol>
        </div>
    );
};

const Players = ({ players, fields }) => {
    const { t, label } = useI18n();
    if (!players.length) return <Empty>{t('breakdown.noData')}</Empty>;
    return (
        <ol className={styles.list}>
            {players.map((row) => (
                <li key={row.playerId} className={styles.row}>
                    <Link to={`/players/${row.player.username}`} className={styles.playerHead}>
                        <Avatar player={row.player} />
                        <strong className="ellipsis">{row.player.displayName}</strong>
                    </Link>
                    {Object.entries(row.picks).map(([key, pick]) => {
                        const field = fields.find((entry) => entry.key === key);
                        return (
                            <dl key={key} className={styles.picks}>
                                <dt>
                                    {label(field?.label) || key}
                                    <span className="muted">
                                        {' '}
                                        · {t('breakdown.distinct', { n: pick.distinct })}
                                    </span>
                                </dt>
                                <dd>
                                    <span className="muted small">{t('breakdown.mostPlayed')}</span>
                                    <span className="ellipsis">
                                        <ValueLabel field={field} value={pick.mostPlayed.value} />
                                    </span>
                                    <span className="tabular small">
                                        {pick.mostPlayed.wins}/{pick.mostPlayed.games} ·{' '}
                                        {pick.mostPlayed.winRate}%
                                    </span>
                                </dd>
                                {pick.best && pick.best.value !== pick.mostPlayed.value && (
                                    <dd>
                                        <span className="muted small">{t('breakdown.best')}</span>
                                        <span className="ellipsis">
                                            <ValueLabel field={field} value={pick.best.value} />
                                        </span>
                                        <span className="tabular small">
                                            {pick.best.wins}/{pick.best.games} · {pick.best.winRate}
                                            %
                                        </span>
                                    </dd>
                                )}
                            </dl>
                        );
                    })}
                </li>
            ))}
        </ol>
    );
};

// The leaderboard's Stats tab: a row of sub-tabs (Overview, one per recorded detail such as
// Commander or Hero, colour identity, matchups, seats, players). The chosen sub-tab is in
// the URL (?tab=stats&stat=commander) so it can be shared.
export const LeaderboardStats = ({ breakdowns: raw, fields, overview, casual = false }) => {
    const { t, label } = useI18n();
    // Yes/no details (Longest Road…) aren't something a player picks.
    const pickable = (key) => fields.find((entry) => entry.key === key)?.type !== 'flag';
    const breakdowns = {
        ...raw,
        players: raw.players
            .map((row) => ({
                ...row,
                picks: Object.fromEntries(
                    Object.entries(row.picks).filter(([key]) => pickable(key))
                ),
            }))
            .filter((row) => Object.keys(row.picks).length),
    };
    const [stat, setStat] = useSearchParam('stat', 'overview');
    const fieldTabs = Object.keys(breakdowns.fields)
        .filter((key) => key !== 'colors')
        .map((key) => {
            const field = fields.find((entry) => entry.key === key);
            return { id: key, label: label(field?.label) || key, field };
        });
    const tabs = [
        { id: 'overview', label: t('breakdown.overview') },
        ...fieldTabs,
        ...(breakdowns.identities.length
            ? [{ id: 'identity', label: t('breakdown.identity') }]
            : []),
        ...(Object.keys(breakdowns.matchups).length
            ? [{ id: 'matchups', label: t('breakdown.matchups') }]
            : []),
        ...(breakdowns.seats.length || breakdowns.tableSizes.length > 1
            ? [{ id: 'seats', label: t('breakdown.seats') }]
            : []),
        ...(breakdowns.players.length ? [{ id: 'players', label: t('breakdown.players') }] : []),
    ];
    const current = tabs.find((tab) => tab.id === stat) || tabs[0];
    const [detailed, setDetailed] = useState(false);

    return (
        <Detailed.Provider value={detailed}>
            <div className="stack-lg" data-tour="simpleStats">
                {tabs.length > 1 && (
                    <ChipRow>
                        {tabs.map((tab) => (
                            <Chip
                                key={tab.id}
                                active={tab.id === current.id}
                                aria-pressed={tab.id === current.id}
                                onClick={() => setStat(tab.id === 'overview' ? '' : tab.id)}
                            >
                                {tab.label}
                            </Chip>
                        ))}
                    </ChipRow>
                )}
                {current.id === 'overview' && overview}
                {current.field && (
                    <ValueList
                        key={current.id}
                        casual={casual}
                        list={breakdowns.fields[current.id]}
                        field={current.field}
                    />
                )}
                {current.id === 'identity' && (
                    <ValueList
                        casual={casual}
                        list={breakdowns.identities}
                        field={{ key: 'identity' }}
                    />
                )}
                {current.id === 'matchups' && (
                    <Matchups matchups={breakdowns.matchups} fields={fields} />
                )}
                {current.id === 'seats' && (
                    <div className="stack-lg">
                        {breakdowns.seats.length > 0 && (
                            <Section title={t('breakdown.seats')}>
                                <p className="small muted">{t('breakdown.seatHint')}</p>
                                <ol className={styles.list}>
                                    {breakdowns.seats.map((entry) => (
                                        <ValueRow
                                            key={entry.value}
                                            entry={entry}
                                            title={t('breakdown.seatN', { n: entry.value })}
                                        />
                                    ))}
                                </ol>
                            </Section>
                        )}
                        {breakdowns.tableSizes.length > 1 && (
                            <Section title={t('breakdown.tableSizes')}>
                                <ol className={styles.list}>
                                    {breakdowns.tableSizes.map((entry) => (
                                        <ValueRow
                                            key={entry.value}
                                            entry={entry}
                                            title={t('breakdown.tableSizeN', { n: entry.value })}
                                        />
                                    ))}
                                </ol>
                            </Section>
                        )}
                    </div>
                )}
                {current.id === 'players' && (
                    <Players players={breakdowns.players} fields={fields} />
                )}
                {current.id !== 'overview' && current.id !== 'players' && (
                    <Button
                        variant="ghost"
                        aria-pressed={detailed}
                        onClick={() => setDetailed((value) => !value)}
                    >
                        {t(detailed ? 'decks.fewerStats' : 'decks.moreStats')}
                    </Button>
                )}
            </div>
        </Detailed.Provider>
    );
};

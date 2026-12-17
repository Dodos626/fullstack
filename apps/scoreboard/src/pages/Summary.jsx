import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import styles from './Summary.module.css';
import { Avatar, ButtonLink, Chip, ChipRow, Empty, Loadable } from '../components/ui';
import { Icon } from '../components/Icon';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';
import { useTitle } from '../hooks/useTitle';
import { useGames } from '../games/GamesContext';
import { getPresentation } from '../games/presentation';
import { GameMark } from '../components/GameMark';
import { ShareButton } from '../share/ShareButton';
import { summaryImage } from '../share/images';

const useNames = () => {
    const { language } = useI18n();
    const locale = language === 'el' ? 'el-GR' : 'en-GB';
    const month = (value, format = 'long') =>
        new Intl.DateTimeFormat(locale, { month: format, timeZone: 'UTC' }).format(
            new Date(Date.UTC(2024, value - 1, 1))
        );
    // 1 Jan 2023 was a Sunday, so day 1 + weekday gives that weekday.
    const weekday = (value) =>
        new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
            new Date(Date.UTC(2023, 0, 1 + value))
        );
    return { month, weekday };
};

const Panel = ({ title, icon, className, children }) => (
    <section className={`${styles.panel} ${className || ''}`}>
        <h2 className={styles.panelTitle}>
            {icon && <Icon name={icon} size={16} />}
            {title}
        </h2>
        {children}
    </section>
);

const Kpi = ({ icon, label, value, children }) => (
    <div className={styles.kpi}>
        <span className={styles.kpiLabel}>
            <Icon name={icon} size={16} />
            {label}
        </span>
        <strong className={styles.kpiValue}>{value}</strong>
        {children}
    </div>
);

const Kpis = ({ totals, streak }) => {
    const { t } = useI18n();

    return (
        <div className={styles.kpis}>
            <Kpi icon="dice" label={t('summary.games')} value={totals.games}>
                <span className={styles.kpiSub}>
                    {t('summary.record', {
                        wins: totals.wins,
                        losses: totals.losses,
                        draws: totals.draws,
                    })}
                </span>
            </Kpi>
            <Kpi icon="trophy" label={t('summary.winRate')} value={`${totals.winRate}%`}>
                <span
                    className={styles.rateBar}
                    role="progressbar"
                    aria-label={t('summary.winRate')}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={totals.winRate}
                >
                    <span style={{ width: `${totals.winRate}%` }} />
                </span>
            </Kpi>
            <Kpi icon="calendar" label={t('summary.days')} value={totals.daysPlayed}>
                {totals.hoursPlayed > 0 && (
                    <span className={styles.kpiSub}>
                        {t('summary.hours', { n: totals.hoursPlayed })}
                    </span>
                )}
            </Kpi>
            <Kpi icon="flame" label={t('summary.streak')} value={streak}>
                <span className={styles.kpiSub}>{t('summary.streakLine', { n: streak })}</span>
            </Kpi>
        </div>
    );
};

const Activity = ({ data }) => {
    const { t } = useI18n();
    const names = useNames();
    const monthly = data.monthly || [];
    const max = Math.max(1, ...monthly.map((entry) => entry.games));
    const busiest = data.busiestMonth?.month;
    const summary = t('summary.chartLabel', {
        months: monthly
            .filter((entry) => entry.games)
            .map((entry) =>
                t('summary.chartMonth', {
                    month: names.month(entry.month),
                    games: entry.games,
                    wins: entry.wins,
                })
            )
            .join('; '),
        busiest: busiest ? names.month(busiest) : '-',
    });

    return (
        <Panel title={t('summary.activity')} icon="chart" className={styles.activity}>
            <div className={styles.chart} role="img" aria-label={summary}>
                {monthly.map((entry) => (
                    <div
                        key={entry.month}
                        className={styles.column}
                        data-busiest={entry.month === busiest || undefined}
                    >
                        <span className={styles.columnTrack}>
                            {entry.month === busiest && (
                                <span className={styles.peak}>
                                    {t('summary.busiest')} · {entry.games}
                                </span>
                            )}
                            <span
                                className={styles.columnBar}
                                style={{ height: `${(entry.games / max) * 100}%` }}
                            >
                                <span
                                    className={styles.columnWins}
                                    style={{
                                        height: `${entry.games ? (entry.wins / entry.games) * 100 : 0}%`,
                                    }}
                                />
                            </span>
                        </span>
                        <span className={styles.columnLabel}>
                            {names.month(entry.month, 'narrow')}
                        </span>
                    </div>
                ))}
            </div>
            <div className={styles.legend} aria-hidden="true">
                <span>
                    <i className={styles.swatchGames} />
                    {t('summary.chartGames')}
                </span>
                <span>
                    <i className={styles.swatchWins} />
                    {t('summary.chartWins')}
                </span>
            </div>
            {data.favouriteDay && (
                <p className={styles.fact}>
                    <Icon name="timer" size={16} />
                    <span>
                        {t('summary.favouriteDay', {
                            day: names.weekday(data.favouriteDay.weekday),
                        })}
                        <span className="muted">
                            {' · '}
                            {t('summary.favouriteLine', { n: data.favouriteDay.games })}
                        </span>
                    </span>
                </p>
            )}
        </Panel>
    );
};

const Favourites = ({ data }) => {
    const { t } = useI18n();
    const picks = [
        data.topCommander && {
            key: 'commander',
            icon: 'cards',
            label: t('summary.commander'),
            pick: data.topCommander,
        },
        data.topHero && {
            key: 'hero',
            icon: 'swords',
            label: t('summary.hero'),
            pick: data.topHero,
        },
        data.topBoardGame && {
            key: 'board',
            icon: 'meeple',
            label: t('summary.boardGame'),
            pick: { ...data.topBoardGame, name: data.topBoardGame.title },
        },
    ].filter(Boolean);

    if (!picks.length) {
        return null;
    }

    return (
        <Panel title={t('summary.favourites')} icon="heart">
            <div className={styles.picks}>
                {picks.map(({ key, icon, label, pick }) => (
                    <div key={key} className={styles.pick}>
                        <span className={styles.pickLabel}>
                            <Icon name={icon} size={14} />
                            {label}
                        </span>
                        <strong className={styles.pickName}>{pick.name}</strong>
                        <span className={styles.pickLine}>
                            {t('summary.pickLine', { games: pick.games, wins: pick.wins })}
                        </span>
                    </div>
                ))}
            </div>
        </Panel>
    );
};

const People = ({ data, username }) => {
    const { t } = useI18n();
    const rows = [
        { key: 'most', icon: 'users', tone: 'plain', label: t('summary.mostPlayed') },
        { key: 'nemesis', icon: 'skull', tone: 'danger', label: t('summary.nemesis') },
        { key: 'favourite', icon: 'target', tone: 'success', label: t('summary.favourite') },
    ]
        .map((row) => ({
            ...row,
            entry: {
                most: data.mostPlayedOpponent,
                nemesis: data.nemesis,
                favourite: data.favouriteOpponent,
            }[row.key],
        }))
        .filter((row) => row.entry?.player);

    if (!rows.length) {
        return null;
    }

    return (
        <Panel title={t('summary.people')} icon="swords">
            <ul className={styles.people}>
                {rows.map(({ key, icon, tone, label, entry }) => (
                    <li key={key}>
                        <Link
                            to={`/vs/${username}/${entry.player.username}`}
                            className={styles.person}
                            data-tone={tone}
                        >
                            <Avatar player={entry.player} />
                            <span className={styles.personText}>
                                <span className={styles.personRole}>
                                    <Icon name={icon} size={14} />
                                    {label}
                                </span>
                                <strong>{entry.player.displayName}</strong>
                            </span>
                            <span className={styles.personRecord}>
                                {t('summary.recordLine', {
                                    wins: entry.wins,
                                    losses: entry.losses,
                                    games: entry.games,
                                })}
                            </span>
                            <Icon name="next" size={16} className={styles.chevron} />
                        </Link>
                    </li>
                ))}
            </ul>
        </Panel>
    );
};

const GameSplit = ({ data }) => {
    const { t, label } = useI18n();
    const { getGame } = useGames();
    const total = data.byGameType.reduce((sum, entry) => sum + entry.games, 0);

    if (!total) {
        return null;
    }

    const rows = data.byGameType.map((entry) => ({
        ...entry,
        name: label(getGame(entry.gameType)?.name) || entry.gameType,
        color: getPresentation(entry.gameType).accent,
        percent: Math.round((entry.games / total) * 100),
    }));

    return (
        <Panel title={t('summary.byGameType')} icon="layers">
            <div
                className={styles.split}
                role="img"
                aria-label={t('summary.splitLabel', {
                    types: rows
                        .map((row) =>
                            t('summary.splitPart', {
                                name: row.name,
                                games: row.games,
                                percent: row.percent,
                            })
                        )
                        .join(', '),
                })}
            >
                {rows.map((row) => (
                    <span
                        key={row.gameType}
                        style={{ flexGrow: row.games, background: row.color }}
                    />
                ))}
            </div>
            <ul className={styles.splitLegend}>
                {rows.map((row) => (
                    <li key={row.gameType}>
                        <span className={styles.splitDot} style={{ background: row.color }} />
                        <GameMark gameType={row.gameType} size={18} />
                        <span className={styles.splitName}>{row.name}</span>
                        <span className={styles.splitCount}>
                            {row.games} · {row.percent}%
                        </span>
                    </li>
                ))}
            </ul>
        </Panel>
    );
};

const Badges = ({ data }) => {
    const { t, formatDate } = useI18n();
    const badges = data.badgesEarnedThisYear;

    return (
        <Panel title={t('summary.badges')} icon="award" className={styles.badgesPanel}>
            {badges.length ? (
                <div className={styles.badgeHead}>
                    <strong className={styles.badgeCount}>{badges.length}</strong>
                    <ul className={styles.badges}>
                        {badges.map((badge) => {
                            const tier = badge.tier ? t(`badges.tier.${badge.tier}`) : null;
                            return (
                                <li
                                    key={`${badge.id}-${badge.tier}`}
                                    className={styles.badge}
                                    data-tier={badge.tier || 'plain'}
                                    title={t(`badges.${badge.id}.desc`, {
                                        target: badge.progress?.target,
                                    })}
                                >
                                    <span className={styles.medal}>
                                        <Icon name={badge.icon} size={14} />
                                    </span>
                                    <span>
                                        {t(`badges.${badge.id}.name`)}
                                        {tier && <span className="visually-hidden"> ({tier})</span>}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ) : (
                <p className="muted small">{t('summary.noBadges')}</p>
            )}
            {data.bestNight && (
                <p className={styles.fact}>
                    <Icon name="star" size={16} />
                    <span>
                        {t('summary.bestNight', {
                            date: formatDate(data.bestNight.date, {
                                day: 'numeric',
                                month: 'long',
                            }),
                        })}
                        <span className="muted">
                            {' · '}
                            {t('summary.bestNightLine', {
                                wins: data.bestNight.wins,
                                games: data.bestNight.games,
                            })}
                        </span>
                    </span>
                </p>
            )}
        </Panel>
    );
};

const Tournaments = ({ tournaments }) => {
    const { t } = useI18n();

    if (!tournaments) {
        return null;
    }

    const best = tournaments.bestFinish;
    const finish = best
        ? best.top
            ? t('summary.topCut', { n: best.place })
            : best.place === 1
              ? t('summary.champion')
              : t('summary.place', { n: best.place })
        : null;

    return (
        <Panel title={t('summary.tournaments')} icon="trophy">
            {tournaments.entered ? (
                <div className={styles.tourney}>
                    <div className={styles.tourneyCount}>
                        <strong>{tournaments.entered}</strong>
                        <span>
                            {t('summary.entered', { n: tournaments.entered })}
                            {tournaments.titles > 0 && (
                                <span className={styles.titles}>
                                    <Icon name="crown" size={14} />
                                    {t('summary.titles', { n: tournaments.titles })}
                                </span>
                            )}
                        </span>
                    </div>
                    {best && (
                        <Link to={`/tournaments/${best.tournamentId}`} className={styles.finish}>
                            <span className={styles.finishLabel}>{t('summary.bestFinish')}</span>
                            <strong data-gold={best.place === 1 && !best.top ? '' : undefined}>
                                {finish}
                            </strong>
                            <span className={styles.finishName}>{best.name}</span>
                        </Link>
                    )}
                </div>
            ) : (
                <p className="muted small">{t('summary.noTournaments')}</p>
            )}
        </Panel>
    );
};

const SummaryBody = ({ data, username }) => {
    const { t } = useI18n();

    if (!data.totals.games) {
        return <Empty icon="calendar">{t('summary.empty', { year: data.year })}</Empty>;
    }

    return (
        <>
            <Kpis totals={data.totals} streak={data.longestWinStreak} />
            <div className={styles.grid}>
                <Activity data={data} />
                <People data={data} username={username} />
                <Favourites data={data} />
                <GameSplit data={data} />
                <Tournaments tournaments={data.tournaments} />
                <Badges data={data} />
            </div>
        </>
    );
};

// Builds the input documented on summaryImage() in src/share/images.js.
const shareInput = (data, t, label, getGame) => ({
    player: data.player,
    year: data.year,
    totals: data.totals,
    top: [
        data.topCommander && { label: t('summary.commander'), value: data.topCommander.name },
        data.topHero && { label: t('summary.hero'), value: data.topHero.name },
        data.topBoardGame && { label: t('summary.boardGame'), value: data.topBoardGame.title },
        data.byGameType[0] && {
            label: t('summary.byGameType'),
            value: label(getGame(data.byGameType[0].gameType)?.name),
        },
        data.longestWinStreak > 1 && { label: t('summary.streak'), value: data.longestWinStreak },
    ].filter(Boolean),
    nemesis: data.nemesis?.player?.displayName || null,
    favouriteOpponent: data.favouriteOpponent?.player?.displayName || null,
});

export const Summary = () => {
    const { username } = useParams();
    const { t, label, language } = useI18n();
    const { getGame } = useGames();
    const [year, setYear] = useState(null);
    const state = useApi(`/scoreboard/players/${username}/summary`, year ? { year } : undefined);
    useTitle(
        state.data
            ? `${state.data.player.displayName} · ${t('summary.title', { year: state.data.year })}`
            : ''
    );

    return (
        <Loadable state={state}>
            {(data) => (
                <div className={styles.page}>
                    <header className={styles.head}>
                        <Link to={`/players/${username}`} className={styles.who}>
                            <Avatar player={data.player} />
                            <span className={styles.whoText}>
                                <span className={styles.whoName}>{data.player.displayName}</span>
                                <h1>{t('summary.title', { year: data.year })}</h1>
                            </span>
                        </Link>
                        {data.totals.games > 0 && (
                            <ShareButton
                                variant="primary"
                                className={styles.share}
                                label={t('summary.share')}
                                fileName={`${data.player.username}-${data.year}`}
                                text={t('summary.shareText', {
                                    name: data.player.firstName,
                                    year: data.year,
                                })}
                                render={() =>
                                    summaryImage(shareInput(data, t, label, getGame), { language })
                                }
                            />
                        )}
                    </header>

                    {data.years.length > 1 && (
                        <nav aria-label={t('summary.years')}>
                            <ChipRow>
                                {data.years.map((entry) => (
                                    <Chip
                                        key={entry}
                                        active={entry === data.year}
                                        aria-pressed={entry === data.year}
                                        onClick={() => setYear(entry)}
                                    >
                                        {entry}
                                    </Chip>
                                ))}
                            </ChipRow>
                        </nav>
                    )}

                    <SummaryBody data={data} username={username} />

                    <ButtonLink to={`/players/${username}`} className={styles.back}>
                        <Icon name="back" size={20} />
                        {t('summary.back')}
                    </ButtonLink>
                </div>
            )}
        </Loadable>
    );
};

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import styles from './Summary.module.css';
import { Avatar, ButtonLink, Chip, ChipRow, Empty, Loadable } from '../components/ui';
import { Icon } from '../components/Icon';
import { BadgeTile } from '../components/Badges';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';
import { useTitle } from '../hooks/useTitle';
import { useGames } from '../games/GamesContext';
import { getPresentation } from '../games/presentation';
import { ShareButton } from '../share/ShareButton';
import { summaryImage } from '../share/images';

const Story = ({ tone, icon, kicker, big, line, children }) => (
    <section className={styles.story} data-tone={tone}>
        {kicker && (
            <span className={styles.kicker}>
                {icon && <Icon name={icon} size={18} />}
                {kicker}
            </span>
        )}
        {big !== undefined && <strong className={styles.big}>{big}</strong>}
        {children}
        {line && <p className={styles.line}>{line}</p>}
    </section>
);

const OpponentStory = ({ kicker, icon, tone, entry, username }) => {
    const { t } = useI18n();

    if (!entry?.player) {
        return null;
    }

    return (
        <Story tone={tone} icon={icon} kicker={kicker}>
            <Link to={`/vs/${username}/${entry.player.username}`} className={styles.opponent}>
                <Avatar player={entry.player} size="large" />
                <strong className={styles.bigName}>{entry.player.firstName}</strong>
            </Link>
            <p className={styles.line}>
                {t('summary.recordLine', {
                    wins: entry.wins,
                    losses: entry.losses,
                    games: entry.games,
                })}
            </p>
        </Story>
    );
};

const PickStory = ({ kicker, icon, tone, pick }) => {
    const { t } = useI18n();

    if (!pick) {
        return null;
    }

    return (
        <Story
            tone={tone}
            icon={icon}
            kicker={kicker}
            line={t('summary.pickLine', { games: pick.games, wins: pick.wins })}
        >
            <strong className={styles.bigName}>{pick.name || pick.title}</strong>
        </Story>
    );
};

const SummaryStories = ({ data, username }) => {
    const { t, label, formatDate, language } = useI18n();
    const { getGame } = useGames();
    const locale = language === 'el' ? 'el-GR' : 'en-GB';
    const { totals, player } = data;
    const monthName = (month) =>
        new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
            new Date(Date.UTC(2024, month - 1, 1))
        );
    // 1 Jan 2023 was a Sunday, so day 1 + weekday gives that weekday.
    const weekdayName = (weekday) =>
        new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
            new Date(Date.UTC(2023, 0, 1 + weekday))
        );

    if (!totals.games) {
        return <Empty icon="calendar">{t('summary.empty', { year: data.year })}</Empty>;
    }

    return (
        <div className={styles.stories}>
            <Story
                tone="accent"
                icon="sparkles"
                kicker={t('summary.intro', { name: player.firstName })}
            >
                <Avatar player={player} size="large" />
                <strong className={styles.huge}>{data.year}</strong>
                {data.firsts?.firstGameAt && (
                    <p className={styles.line}>
                        {t('summary.firstGame', { date: formatDate(data.firsts.firstGameAt) })}
                    </p>
                )}
            </Story>

            <Story
                tone="gold"
                icon="dice"
                kicker={t('summary.games')}
                big={totals.games}
                line={t('summary.gamesLine', {
                    wins: totals.wins,
                    losses: totals.losses,
                    draws: totals.draws ? t('summary.drawsPart', { n: totals.draws }) : '',
                })}
            />

            <Story
                tone="success"
                icon="trophy"
                kicker={t('summary.winRate')}
                big={`${totals.winRate}%`}
            >
                <span className={styles.bar} aria-hidden="true">
                    <span style={{ width: `${totals.winRate}%` }} />
                </span>
            </Story>

            <Story
                tone="plain"
                icon="calendar"
                kicker={t('summary.days')}
                big={totals.daysPlayed}
                line={totals.hoursPlayed ? `${totals.hoursPlayed} ${t('summary.hours')}` : null}
            />

            {data.busiestMonth && (
                <Story
                    tone="accent"
                    icon="chart"
                    kicker={t('summary.busiestMonth')}
                    line={t('summary.busiestLine', { n: data.busiestMonth.games })}
                >
                    <strong className={styles.bigName}>{monthName(data.busiestMonth.month)}</strong>
                </Story>
            )}

            {data.favouriteDay && (
                <Story
                    tone="plain"
                    icon="timer"
                    kicker={t('summary.favouriteDay')}
                    line={t('summary.favouriteLine', { n: data.favouriteDay.games })}
                >
                    <strong className={styles.bigName}>
                        {weekdayName(data.favouriteDay.weekday)}
                    </strong>
                </Story>
            )}

            {data.byGameType.length > 1 && (
                <Story tone="plain" icon="layers" kicker={t('summary.byGameType')}>
                    <ul className={styles.types}>
                        {data.byGameType.map((entry) => (
                            <li key={entry.gameType}>
                                <span
                                    className={styles.typeIcon}
                                    style={{ color: getPresentation(entry.gameType).accent }}
                                >
                                    <Icon name={getPresentation(entry.gameType).icon} size={22} />
                                </span>
                                <span className={styles.typeText}>
                                    <strong>{label(getGame(entry.gameType)?.name)}</strong>
                                    <span className="small muted tabular">
                                        {t('summary.pickLine', {
                                            games: entry.games,
                                            wins: entry.wins,
                                        })}
                                    </span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </Story>
            )}

            <PickStory
                tone="danger"
                icon="cards"
                kicker={t('summary.commander')}
                pick={data.topCommander}
            />
            <PickStory tone="gold" icon="swords" kicker={t('summary.hero')} pick={data.topHero} />
            <PickStory
                tone="success"
                icon="meeple"
                kicker={t('summary.boardGame')}
                pick={data.topBoardGame}
            />

            <OpponentStory
                tone="plain"
                icon="users"
                kicker={t('summary.mostPlayed')}
                entry={data.mostPlayedOpponent}
                username={username}
            />
            <OpponentStory
                tone="danger"
                icon="skull"
                kicker={t('summary.nemesis')}
                entry={data.nemesis}
                username={username}
            />
            <OpponentStory
                tone="success"
                icon="target"
                kicker={t('summary.favourite')}
                entry={data.favouriteOpponent}
                username={username}
            />

            {data.longestWinStreak > 1 && (
                <Story
                    tone="gold"
                    icon="flame"
                    kicker={t('summary.streak')}
                    big={data.longestWinStreak}
                    line={t('summary.streakLine')}
                />
            )}

            {data.bestNight && (
                <Story
                    tone="accent"
                    icon="star"
                    kicker={t('summary.bestNight')}
                    line={t('summary.bestNightLine', {
                        wins: data.bestNight.wins,
                        games: data.bestNight.games,
                    })}
                >
                    <strong className={styles.bigName}>
                        {formatDate(data.bestNight.date, { day: 'numeric', month: 'long' })}
                    </strong>
                </Story>
            )}

            <Story tone="gold" icon="award" kicker={t('summary.badges')}>
                {data.badgesEarnedThisYear.length ? (
                    <>
                        <strong className={styles.big}>{data.badgesEarnedThisYear.length}</strong>
                        <div className={styles.badges}>
                            {data.badgesEarnedThisYear.map((badge) => (
                                <BadgeTile key={`${badge.id}-${badge.tier}`} badge={badge} />
                            ))}
                        </div>
                    </>
                ) : (
                    <p className={styles.line}>{t('summary.noBadges')}</p>
                )}
            </Story>
        </div>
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

    // Snap between story cards while this page is open.
    useEffect(() => {
        document.documentElement.classList.add(styles.snapRoot);
        return () => document.documentElement.classList.remove(styles.snapRoot);
    }, []);

    return (
        <Loadable state={state}>
            {(data) => (
                <div className="stack-lg">
                    <header className={styles.head}>
                        <h1>{t('summary.title', { year: data.year })}</h1>
                        <span className="muted">{data.player.displayName}</span>
                    </header>

                    {data.years.length > 1 && (
                        <ChipRow>
                            {data.years.map((entry) => (
                                <Chip
                                    key={entry}
                                    active={entry === data.year}
                                    onClick={() => setYear(entry)}
                                >
                                    {entry}
                                </Chip>
                            ))}
                        </ChipRow>
                    )}

                    <SummaryStories data={data} username={username} />

                    <div className={styles.actions}>
                        {data.totals.games > 0 && (
                            <ShareButton
                                variant="primary"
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
                        <ButtonLink to={`/players/${username}`}>
                            <Icon name="back" size={20} />
                            {t('summary.back')}
                        </ButtonLink>
                    </div>
                </div>
            )}
        </Loadable>
    );
};

import { Link } from 'react-router-dom';
import styles from './Bracket.module.css';
import { Icon } from './Icon';
import { useI18n } from '../i18n/I18nContext';
import { matchName } from '../games/tournament';

const FINISHED = ['done', 'auto', 'walkover'];

const Slot = ({ slot, match, name, t }) => {
    const decided = Boolean(match.winnerId);
    const won = decided && slot.playerId && slot.playerId === match.winnerId;
    const lost = decided && slot.playerId && slot.playerId !== match.winnerId;
    return (
        <li
            className={[styles.slot, won && styles.won, lost && styles.lost]
                .filter(Boolean)
                .join(' ')}
        >
            <span className={styles.seed}>{slot.seed ?? '–'}</span>
            <span className={styles.name}>
                {slot.playerId ? (
                    name(slot.playerId)
                ) : (
                    <span className={styles.placeholder}>
                        {slot.bye
                            ? t('elim.bye')
                            : slot.from
                              ? t(slot.kind === 'loser' ? 'elim.loserOf' : 'elim.winnerOf', {
                                    n: slot.from,
                                })
                              : t('bracket.seedN', { n: slot.seed })}
                    </span>
                )}
            </span>
            {won && <Icon name="check" size={14} label={t('bracket.advances')} />}
        </li>
    );
};

const MatchCard = ({ match, name }) => {
    const { t } = useI18n();
    const bye = match.status === 'auto';
    const body = (
        <>
            <span className={styles.matchHead}>
                {bye ? (
                    t('elim.bye')
                ) : (
                    <>
                        {t('elim.matchN', { n: match.number })}
                        {match.status === 'walkover' && ` · ${t('elim.walkover')}`}
                        {match.status === 'playing' && (
                            <span className={styles.livePill}>{t('elim.playing')}</span>
                        )}
                    </>
                )}
            </span>
            <ol className={styles.slots}>
                {match.slots.map((slot, index) => (
                    <Slot key={index} slot={slot} match={match} name={name} t={t} />
                ))}
            </ol>
        </>
    );
    const className = [styles.match, bye && styles.byeMatch].filter(Boolean).join(' ');
    return match.gameId ? (
        <Link to={`/games/${match.gameId}`} className={className}>
            {body}
        </Link>
    ) : (
        <div className={className}>{body}</div>
    );
};

// One bracket section drawn as columns of rounds; matches that move on to the same match
// in the next column are grouped so a connector joins them.
const Section = ({ section, bracket, name, champion }) => {
    const { t } = useI18n();
    const columns = section.rounds.map((round, index) => {
        const nextIds = new Set((section.rounds[index + 1]?.tables || []).map((match) => match.id));
        const groups = [];
        for (const match of round.tables) {
            const last = groups.at(-1);
            if (last && match.next && last.next === match.next && nextIds.has(match.next)) {
                last.items.push(match);
            } else {
                groups.push({ next: match.next, feeds: nextIds.has(match.next), items: [match] });
            }
        }
        return { round, groups, title: matchName(round.tables[0], bracket, t) };
    });
    const done = section.rounds.every((round) =>
        round.tables.every((match) => FINISHED.includes(match.status))
    );

    return (
        <section className={styles.elimSection} aria-label={t(`elim.section.${section.key}`)}>
            <h3 className={styles.sectionTitle}>
                {t(`elim.section.${section.key}`)}
                {done && <Icon name="check" size={14} />}
            </h3>
            <div className={styles.scroller} tabIndex={0}>
                <div className={styles.bracket}>
                    {columns.map((column) => (
                        <div key={column.round.round} className={styles.column}>
                            <h4 className={styles.columnTitle}>{column.title}</h4>
                            <div className={styles.columnBody}>
                                {column.groups.map((group) => (
                                    <div
                                        key={group.items[0].id}
                                        className={`${styles.group} ${group.feeds ? styles.feeds : ''}`}
                                        style={{ '--k': group.items.length }}
                                    >
                                        {group.items.map((match) => (
                                            <div key={match.id} className={styles.cell}>
                                                <MatchCard match={match} name={name} />
                                            </div>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                    {champion !== undefined && (
                        <div className={styles.column}>
                            <h4 className={styles.columnTitle}>{t('bracket.champion')}</h4>
                            <div className={styles.columnBody}>
                                <div className={styles.group}>
                                    <div className={styles.cell}>
                                        <div
                                            className={`${styles.champion} ${champion ? styles.championWon : ''}`}
                                        >
                                            <Icon name="trophy" size={22} />
                                            <strong>{champion || t('bracket.tbd')}</strong>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
};

// Single elimination: one bracket (and the 3rd place match). Double elimination: the
// winners bracket, the losers bracket below it and the grand final.
export const EliminationBracket = ({ bracket, entrants, nameOf }) => {
    const { t } = useI18n();
    const name = (id) =>
        (nameOf ? nameOf(id) : entrants.find((entry) => entry.id === id)?.displayName) || '?';
    const champion = bracket.championId ? name(bracket.championId) : null;
    const finalKey = bracket.type === 'double' ? 'GF' : 'W';

    return (
        <div className="stack-lg">
            <p className="small muted">
                {bracket.projected
                    ? t('elim.projected', { size: bracket.size })
                    : t(bracket.type === 'double' ? 'elim.doubleHint' : 'elim.singleHint')}
            </p>
            {bracket.sections.map((section) => (
                <Section
                    key={section.key}
                    section={section}
                    bracket={bracket}
                    name={name}
                    champion={section.key === finalKey ? champion : undefined}
                />
            ))}
        </div>
    );
};

// Stages of an elimination event: each bracket round (single) or each bracket (double),
// then the champion.
export const eliminationStages = (bracket, t) => {
    const finished = (tables) => tables.every((match) => FINISHED.includes(match.status));
    const played = (tables) => tables.filter((match) => match.playedIn).map((m) => m.playedIn);
    const detail = (tables) => {
        const rounds = played(tables);
        return rounds.length
            ? t('tournament.round', { n: Math.min(...rounds) })
            : t('bracket.upcoming');
    };
    if (bracket.type === 'double') {
        return bracket.sections.map((section) => {
            const tables = section.rounds.flatMap((round) => round.tables);
            const real = tables.filter((match) => match.status !== 'auto');
            return {
                key: section.key,
                label: t(`elim.section.${section.key}`),
                detail: t('elim.matchesDone', {
                    n: real.filter((match) => FINISHED.includes(match.status)).length,
                    total: real.length,
                }),
                done: finished(tables),
            };
        });
    }
    return bracket.sections.flatMap((section) =>
        section.rounds.map((round) => ({
            key: `${section.key}-${round.round}`,
            label: matchName(round.tables[0], bracket, t),
            detail: detail(round.tables),
            done: finished(round.tables),
        }))
    );
};

import { Link } from 'react-router-dom';
import styles from './Bracket.module.css';
import { Icon } from './Icon';
import { useI18n } from '../i18n/I18nContext';
import { EliminationBracket, eliminationStages } from './EliminationBracket';

const roundName = (round, t) => {
    const size =
        round.tables.reduce((sum, table) => sum + table.slots.length, 0) + round.waiting.length;
    return round.tables.length === 1 && !round.waiting.length
        ? t('structure.final')
        : t('structure.playoff', { n: size });
};

// Swiss → each cut round → champion, with the current stage highlighted.
export const StageFlow = ({ bracket, structure, status, currentRound, tv }) => {
    const { t } = useI18n();
    const swissDone = bracket ? bracket.swissPlayed >= bracket.swissRounds : status === 'finished';
    const swissRounds = bracket?.swissRounds ?? structure.rounds ?? structure.recommended?.rounds;
    const swissPlayed = bracket?.swissPlayed ?? Math.min(currentRound, swissRounds || currentRound);
    const stages = [
        ...(bracket?.sections ? eliminationStages(bracket, t) : []),
        !bracket?.sections && {
            key: 'swiss',
            label: structure.structure === 'roundrobin' ? t('elim.roundRobin') : t('bracket.swiss'),
            detail: t('bracket.roundsOf', { n: swissPlayed, total: swissRounds }),
            done: swissDone,
        },
        ...(bracket?.sections ? [] : bracket?.rounds || []).map((round, index) => ({
            key: `cut-${index}`,
            label: roundName(round, t),
            detail: round.round ? t('tournament.round', { n: round.round }) : t('bracket.upcoming'),
            done: round.tables.every((table) => table.winnerId),
        })),
        {
            key: 'end',
            label: bracket ? t('bracket.champion') : t('bracket.finalStandings'),
            detail: status === 'finished' ? t('tournament.status.finished') : '',
            done: status === 'finished',
            end: true,
        },
    ].filter(Boolean);
    const current = stages.findIndex((stage) => !stage.done);

    return (
        <ol className={`${styles.flow} ${tv ? styles.tv : ''}`} aria-label={t('bracket.flow')}>
            {stages.map((stage, index) => (
                <li
                    key={stage.key}
                    className={[
                        styles.stage,
                        stage.done && styles.stageDone,
                        index === current && status !== 'draft' && styles.stageCurrent,
                    ]
                        .filter(Boolean)
                        .join(' ')}
                    aria-current={index === current ? 'step' : undefined}
                >
                    <span className={styles.stageIcon} aria-hidden="true">
                        <Icon
                            name={stage.end ? 'trophy' : stage.done ? 'check' : 'swords'}
                            size={14}
                        />
                    </span>
                    <span className={styles.stageText}>
                        <strong>{stage.label}</strong>
                        {stage.detail && <span>{stage.detail}</span>}
                    </span>
                </li>
            ))}
        </ol>
    );
};

const Slot = ({ slot, winnerId, decided, name, t }) => {
    const won = decided && slot.playerId && slot.playerId === winnerId;
    const lost = decided && slot.playerId && slot.playerId !== winnerId;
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
                        {slot.from
                            ? t('bracket.winnerOf', { n: slot.from })
                            : t('bracket.seedN', { n: slot.seed })}
                    </span>
                )}
            </span>
            {won && <Icon name="check" size={14} label={t('bracket.advances')} />}
        </li>
    );
};

const Match = ({ table, index, name, rows }) => {
    const { t } = useI18n();
    const decided = Boolean(table.winnerId);
    const body = (
        <>
            <span className={styles.matchHead}>{t('bracket.tableN', { n: index + 1 })}</span>
            <ol className={styles.slots}>
                {table.slots.map((slot, slotIndex) => (
                    <Slot
                        key={slot.playerId || `${slot.seed}-${slot.from}-${slotIndex}`}
                        slot={slot}
                        winnerId={table.winnerId}
                        decided={decided}
                        name={name}
                        t={t}
                    />
                ))}
            </ol>
        </>
    );
    const style = { '--rows': rows };
    return table.gameId ? (
        <Link to={`/games/${table.gameId}`} className={styles.match} style={style}>
            {body}
        </Link>
    ) : (
        <div className={styles.match} style={style}>
            {body}
        </div>
    );
};

// Single-elimination top cut drawn as a connected bracket. Each column is a cut round;
// tables that feed the same next table are grouped so a connector joins them.
// `tv` scales it up for reading across the room; `nameOf` overrides how players are named.
export const Bracket = ({ bracket, entrants, tv, nameOf }) => {
    const { t } = useI18n();
    if (bracket.sections) {
        return <EliminationBracket bracket={bracket} entrants={entrants} nameOf={nameOf} />;
    }
    const name = (id) => {
        if (nameOf) return nameOf(id) || '?';
        const player = entrants.find((entry) => entry.id === id);
        return player?.displayName || '?';
    };
    const champion = bracket.championId ? name(bracket.championId) : null;
    const columns = bracket.rounds.map((round, index) => {
        const next = bracket.rounds[index + 1];
        const items = round.tables.map((table, tableIndex) => ({
            key: `t${tableIndex}`,
            table,
            index: tableIndex,
        }));
        if (round.waiting.length) {
            items.push({
                key: 'waiting',
                table: { slots: round.waiting, winnerId: null },
                waiting: true,
            });
        }
        const rows = Math.max(...items.map((item) => item.table.slots.length));
        // Group by the next-round table each item feeds (multiplayer finals take everyone).
        const groups = next
            ? next.tables.map((_, nextIndex) =>
                  next.tables.length === 1
                      ? items
                      : items.filter((item) => Math.floor(item.index / 2) === nextIndex)
              )
            : [items];
        return { round, groups, rows };
    });

    return (
        <div className={`stack ${tv ? styles.tv : ''}`}>
            {bracket.projected && <p className="small muted">{t('bracket.projected')}</p>}
            <div
                className={styles.scroller}
                tabIndex={tv ? undefined : 0}
                aria-label={t('bracket.title')}
            >
                <div className={styles.bracket}>
                    {columns.map((column, columnIndex) => (
                        <section
                            key={columnIndex}
                            className={styles.column}
                            aria-label={roundName(column.round, t)}
                        >
                            <h3 className={styles.columnTitle}>{roundName(column.round, t)}</h3>
                            <div className={styles.columnBody}>
                                {column.groups.map((group, groupIndex) => (
                                    <div
                                        key={groupIndex}
                                        className={`${styles.group} ${styles.feeds}`}
                                        style={{ '--k': group.length }}
                                    >
                                        {group.map((item) => (
                                            <div key={item.key} className={styles.cell}>
                                                {item.waiting ? (
                                                    <div
                                                        className={`${styles.match} ${styles.waiting}`}
                                                        style={{ '--rows': column.rows }}
                                                    >
                                                        <span className={styles.matchHead}>
                                                            {t('bracket.waiting')}
                                                        </span>
                                                        <ol className={styles.slots}>
                                                            {item.table.slots.map((slot) => (
                                                                <Slot
                                                                    key={slot.seed}
                                                                    slot={slot}
                                                                    name={name}
                                                                    t={t}
                                                                />
                                                            ))}
                                                        </ol>
                                                    </div>
                                                ) : (
                                                    <Match
                                                        table={item.table}
                                                        index={item.index}
                                                        name={name}
                                                        rows={column.rows}
                                                    />
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </section>
                    ))}
                    <section className={styles.column} aria-label={t('bracket.champion')}>
                        <h3 className={styles.columnTitle}>{t('bracket.champion')}</h3>
                        <div className={styles.columnBody}>
                            <div className={styles.group} style={{ '--k': 1 }}>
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
                    </section>
                </div>
            </div>
        </div>
    );
};

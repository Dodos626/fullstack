import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import styles from './pages.module.css';
import dstyles from '../components/domain.module.css';
import { useApi } from '../hooks/useApi';
import { useTitle } from '../hooks/useTitle';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { Button, Card, Empty, Loadable, Section } from '../components/ui';
import { Icon } from '../components/Icon';
import { Columns, Donut } from '../components/Charts';
import { GameCard } from '../components/GameCard';
import { DeckForm, deckIdentity } from '../components/PlayerDecks';

const MatchupList = ({ rows, t }) => (
    <div className={dstyles.list}>
        {rows.map((row) => (
            <div key={row.name} className={dstyles.listItem}>
                <span className="grow ellipsis">{row.name}</span>
                <span className="small muted tabular">
                    {row.wins}–{row.losses}
                    {row.draws ? `–${row.draws}` : ''}
                </span>
                <strong className="tabular">{t('decks.winRate', { n: row.winRate })}</strong>
            </div>
        ))}
    </div>
);

// One saved deck: record, results per month, best and worst matchups, latest matches.
export const DeckPage = () => {
    const { username, deckId } = useParams();
    const { t, label } = useI18n();
    const { getFormat, deckRules } = useGames();
    const player = useApi(`/scoreboard/players/${username}`);
    const playerId = player.data?.player?.id;
    const state = useApi(playerId ? `/scoreboard/players/${playerId}/decks/${deckId}` : null);
    const [editing, setEditing] = useState(false);
    useTitle(state.data?.deck.label || t('decks.title'));

    return (
        <Loadable state={playerId ? state : player}>
            {(data) => {
                if (!data.deck) return null;
                const { deck, record } = data;
                const identity = deckIdentity(deck, deckRules);
                return (
                    <div className="stack-lg" data-tour="deckPage">
                        <header className={styles.hero}>
                            <Link className="small muted" to={`/players/${username}?tab=decks`}>
                                {data.player.displayName}
                            </Link>
                            <h1>{deck.label}</h1>
                            <div className={styles.heroMeta}>
                                <span>{label(getFormat(deck.gameType, deck.format)?.name)}</span>
                                {deck.name && identity && <span>{identity}</span>}
                                {deck.archived && <span>{t('decks.archived')}</span>}
                            </div>
                            <div className="row-wrap">
                                {deck.link && (
                                    <a
                                        href={deck.link}
                                        target="_blank"
                                        rel="noopener noreferrer nofollow"
                                        className="small"
                                        data-tour="deckListLink"
                                    >
                                        <Icon name="share" size={16} /> {t('decks.openList')}
                                    </a>
                                )}
                                {data.canManage && (
                                    <Button size="small" onClick={() => setEditing(true)}>
                                        <Icon name="edit" size={16} />
                                        {t('decks.edit')}
                                    </Button>
                                )}
                            </div>
                        </header>

                        {record.games === 0 ? (
                            <Empty icon="cards">{t('decks.noMatches')}</Empty>
                        ) : (
                            <>
                                <Card className="row" style={{ gap: 16 }} data-tour="deckRecord">
                                    <Donut
                                        value={record.wins}
                                        total={record.games}
                                        label={`${record.winRate}%`}
                                        sublabel={t('decks.winRateShort')}
                                    />
                                    <div className="stack" style={{ gap: 4 }}>
                                        <strong>{t('decks.matchesN', { n: record.games })}</strong>
                                        <span className="small muted tabular">
                                            {t('decks.record', {
                                                wins: record.wins,
                                                losses: record.losses,
                                                draws: record.draws,
                                            })}
                                        </span>
                                        {record.games < 3 && (
                                            <span className="small muted">
                                                {t('decks.smallSample')}
                                            </span>
                                        )}
                                    </div>
                                </Card>

                                {data.months.length > 1 && (
                                    <Section title={t('decks.overTime')}>
                                        <Columns
                                            data={data.months}
                                            value={(entry) => entry.winRate}
                                            label={(entry) => entry.month.slice(5)}
                                            format={(value) => `${Math.round(value)}%`}
                                            max={100}
                                        />
                                    </Section>
                                )}

                                <Section title={t('decks.matchups')}>
                                    {data.best.length || data.worst.length ? (
                                        <div className="stack" data-tour="deckMatchups">
                                            {data.best.length > 0 && (
                                                <>
                                                    <span className="small muted">
                                                        {t('decks.best')}
                                                    </span>
                                                    <MatchupList rows={data.best} t={t} />
                                                </>
                                            )}
                                            {data.worst.length > 0 && (
                                                <>
                                                    <span className="small muted">
                                                        {t('decks.worst')}
                                                    </span>
                                                    <MatchupList rows={data.worst} t={t} />
                                                </>
                                            )}
                                        </div>
                                    ) : (
                                        <p className="small muted">{t('decks.matchupsHint')}</p>
                                    )}
                                </Section>

                                <Section title={t('decks.history')}>
                                    <div className="stack">
                                        {data.recentGames.map((game) => (
                                            <GameCard key={game.id} game={game} showLeaderboard />
                                        ))}
                                    </div>
                                </Section>
                            </>
                        )}
                        {editing && (
                            <DeckForm
                                playerId={data.player.id}
                                deck={deck}
                                onClose={() => setEditing(false)}
                            />
                        )}
                    </div>
                );
            }}
        </Loadable>
    );
};

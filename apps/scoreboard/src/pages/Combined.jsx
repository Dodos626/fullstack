import { useState } from 'react';
import styles from './pages.module.css';
import { Chip, ChipRow, Loadable, Section, Segmented } from '../components/ui';
import { MIN_RANKED_GAMES, Podium, Standings } from '../components/Standings';
import { FieldStats } from '../components/Stats';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';
import { useTitle } from '../hooks/useTitle';
import { useGames } from '../games/GamesContext';

export const Combined = () => {
    const { t } = useI18n();
    const { allFields } = useGames();
    const placeState = useApi('/scoreboard/club');
    const [mode, setMode] = useState('tag');
    const [tag, setTag] = useState('');
    const [selected, setSelected] = useState([]);
    const params =
        mode === 'tag'
            ? { tag: tag || undefined }
            : { leaderboards: selected.length ? selected.join(',') : undefined };
    const state = useApi('/scoreboard/standings', params);
    useTitle(t('place.combinedTitle'));

    const toggle = (id) =>
        setSelected((current) =>
            current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]
        );

    return (
        <Loadable state={placeState}>
            {(place) => (
                <div className="stack-lg">
                    <header className={styles.hero}>
                        <h1>{t('place.combinedTitle')}</h1>
                        <p className="muted small">{t('place.combinedHint')}</p>
                        <p className="muted small">{t('leaderboard.competitiveOnly')}</p>
                    </header>

                    <Segmented
                        value={mode}
                        onChange={setMode}
                        options={[
                            { value: 'tag', label: t('place.byTag') },
                            { value: 'pick', label: t('place.byLeaderboards') },
                        ]}
                    />

                    {mode === 'tag' ? (
                        <ChipRow>
                            <Chip active={!tag} onClick={() => setTag('')}>
                                {t('place.allLeaderboards')}
                            </Chip>
                            {place.tags.map((entry) => (
                                <Chip
                                    key={entry}
                                    active={tag === entry}
                                    onClick={() => setTag(entry)}
                                >
                                    #{entry}
                                </Chip>
                            ))}
                        </ChipRow>
                    ) : (
                        <div className="row-wrap">
                            {place.leaderboards
                                .filter((entry) => entry.mode !== 'casual')
                                .map((leaderboard) => (
                                    <Chip
                                        key={leaderboard.id}
                                        active={selected.includes(leaderboard.id)}
                                        onClick={() => toggle(leaderboard.id)}
                                    >
                                        {leaderboard.name}
                                    </Chip>
                                ))}
                        </div>
                    )}

                    <Loadable state={state}>
                        {(data) => (
                            <div className="stack-lg">
                                <p className="small muted">
                                    {data.leaderboards.map((entry) => entry.name).join(' + ')} ·{' '}
                                    {t('leaderboard.totalGames', { n: data.totals.games })} ·{' '}
                                    {t('leaderboard.totalPlayers', { n: data.totals.players })}
                                </p>
                                <Podium rows={data.standings} minGames={MIN_RANKED_GAMES} />
                                <Standings rows={data.standings} minGames={MIN_RANKED_GAMES} />
                                <Section title={t('leaderboard.stats')}>
                                    <FieldStats
                                        stats={data.stats}
                                        fields={data.leaderboards.flatMap((entry) =>
                                            allFields(entry)
                                        )}
                                    />
                                </Section>
                            </div>
                        )}
                    </Loadable>
                </div>
            )}
        </Loadable>
    );
};

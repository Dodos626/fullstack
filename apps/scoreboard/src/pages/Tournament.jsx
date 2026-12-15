import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import styles from './pages.module.css';
import {
    Badge,
    Button,
    ButtonLink,
    Empty,
    Loadable,
    Section,
    Tabs,
    useToast,
} from '../components/ui';
import { Standings } from '../components/Standings';
import { GameCard } from '../components/GameCard';
import { RoundTimer } from '../components/RoundTimer';
import { useApi } from '../hooks/useApi';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useGames } from '../games/GamesContext';
import { RecordGameSheet } from '../forms/RecordGameSheet';
import { TournamentForm } from '../forms/TournamentForm';
import { EntrantsSheet } from '../forms/EntrantsSheet';
import { Icon } from '../components/Icon';
import { ShareButton } from '../share/ShareButton';
import { tournamentResultImage } from '../share/images';

const Controls = ({ data, onChange }) => {
    const { t } = useI18n();
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const { tournament } = data;

    const update = async (body) => {
        setBusy(true);
        try {
            onChange(await api.patch(`/scoreboard/tournaments/${tournament.id}`, body));
        } catch (error) {
            toast(error.message);
        } finally {
            setBusy(false);
        }
    };

    if (tournament.status === 'draft') {
        return (
            <Button
                variant="primary"
                block
                disabled={busy}
                onClick={() => update({ status: 'live' })}
            >
                ▶ {t('tournament.start')}
            </Button>
        );
    }

    if (tournament.status === 'finished') {
        return (
            <Button block disabled={busy} onClick={() => update({ status: 'live' })}>
                {t('tournament.reopen')}
            </Button>
        );
    }

    return (
        <div className="stack">
            <div className={styles.controls}>
                <Button
                    disabled={busy || tournament.currentRound <= 1}
                    onClick={() => update({ currentRound: tournament.currentRound - 1 })}
                >
                    <Icon name="back" />
                    {t('tournament.previousRound')}
                </Button>
                <Button
                    variant="primary"
                    disabled={busy}
                    onClick={() => update({ currentRound: tournament.currentRound + 1 })}
                >
                    {t('tournament.nextRound')}
                    <Icon name="next" />
                </Button>
            </div>
            <div className={styles.controls}>
                {[50, 30].map((minutes) => (
                    <Button
                        key={minutes}
                        size="small"
                        disabled={busy}
                        onClick={() => update({ roundMinutes: minutes })}
                    >
                        <Icon name="timer" />
                        {t('tournament.setTimer', { n: minutes })}
                    </Button>
                ))}
                {tournament.roundEndsAt && (
                    <Button
                        size="small"
                        disabled={busy}
                        onClick={() => update({ roundMinutes: 0 })}
                    >
                        {t('tournament.clearTimer')}
                    </Button>
                )}
            </div>
            <Button variant="danger" disabled={busy} onClick={() => update({ status: 'finished' })}>
                ■ {t('tournament.finish')}
            </Button>
        </div>
    );
};

export const Tournament = () => {
    const { id } = useParams();
    const { t, label, formatDate, language } = useI18n();
    const { canEdit } = useAuth();
    const { getGame, getFormat } = useGames();
    const navigate = useNavigate();
    const toast = useToast();
    const state = useApi(`/scoreboard/tournaments/${id}`, null, { interval: 15000 });
    const [tab, setTab] = useState('rounds');
    const [sheet, setSheet] = useState(null);

    const remove = async () => {
        if (!window.confirm(t('common.confirmDelete'))) {
            return;
        }
        try {
            await api.delete(`/scoreboard/tournaments/${id}`);
            navigate(-1);
        } catch (error) {
            toast(error.message);
        }
    };

    return (
        <Loadable state={state}>
            {(data) => {
                const { tournament, leaderboard } = data;
                const kind = getGame(leaderboard.gameType)?.tournamentKinds.find(
                    (entry) => entry.id === tournament.kind
                );
                const activeEntrants = data.entrants.filter((entry) => !entry.dropped);
                const currentRound = data.rounds.find(
                    (round) => round.round === tournament.currentRound
                );
                const seated = new Set(
                    (currentRound?.games || []).flatMap((game) =>
                        game.participants.map((entry) => entry.playerId)
                    )
                );
                const unseated = activeEntrants.filter((entry) => !seated.has(entry.id));

                return (
                    <div className="stack-lg">
                        <header className={styles.hero}>
                            <Link className="small muted" to={`/${leaderboard.slug}`}>
                                {leaderboard.name}
                            </Link>
                            <div className="spread">
                                <h1>{tournament.name}</h1>
                                <Badge live={tournament.status === 'live'}>
                                    {t(`tournament.status.${tournament.status}`)}
                                </Badge>
                            </div>
                            <div className={styles.heroMeta}>
                                <span>{label(kind?.name) || tournament.kind}</span>
                                <span>{formatDate(tournament.startsAt)}</span>
                                <span>
                                    {t('tournament.entrantsCount', { n: activeEntrants.length })}
                                </span>
                                {tournament.currentRound > 0 && (
                                    <span>
                                        {t('tournament.round', { n: tournament.currentRound })}
                                    </span>
                                )}
                            </div>
                            {tournament.notes && <p className="muted">{tournament.notes}</p>}
                        </header>

                        {tournament.status === 'live' && (
                            <RoundTimer tournament={tournament} serverTime={data.serverTime} />
                        )}

                        <ButtonLink to={`/live/${tournament.id}`} block>
                            <Icon name="tv" />
                            {t('tournament.liveView')}
                        </ButtonLink>

                        {data.standings.some((row) => row.games > 0) && (
                            <ShareButton
                                block
                                label={t('share.results')}
                                fileName={tournament.name}
                                text={`${tournament.name} · ${leaderboard.name}`}
                                render={() =>
                                    tournamentResultImage(tournament, data.standings, leaderboard, {
                                        language,
                                        formatLabel:
                                            label(
                                                getFormat(leaderboard.gameType, leaderboard.format)
                                                    ?.name
                                            ) || label(kind?.name),
                                    })
                                }
                            />
                        )}

                        {canEdit && (
                            <Controls data={data} onChange={(next) => state.setData(next)} />
                        )}

                        <Tabs
                            value={tab}
                            onChange={setTab}
                            tabs={[
                                { id: 'rounds', label: t('tournament.rounds') },
                                { id: 'standings', label: t('tournament.standings') },
                                {
                                    id: 'entrants',
                                    label: `${t('tournament.entrants')} · ${activeEntrants.length}`,
                                },
                            ]}
                        />

                        {tab === 'rounds' && (
                            <div className="stack-lg">
                                {canEdit && tournament.status !== 'finished' && (
                                    <Button
                                        variant="primary"
                                        block
                                        onClick={() => setSheet('table')}
                                    >
                                        <Icon name="plus" />
                                        {t('tournament.addTable')} ·{' '}
                                        {t('tournament.round', {
                                            n: Math.max(1, tournament.currentRound),
                                        })}
                                    </Button>
                                )}
                                {data.rounds.length === 0 && (
                                    <Empty>{t('tournament.noTables')}</Empty>
                                )}
                                {[...data.rounds].reverse().map((round) => (
                                    <Section
                                        key={round.round}
                                        title={t('tournament.round', { n: round.round })}
                                    >
                                        {round.games.map((game) => (
                                            <GameCard
                                                key={game.id}
                                                game={{ ...game, leaderboard }}
                                            />
                                        ))}
                                    </Section>
                                ))}
                                {canEdit &&
                                    unseated.length > 0 &&
                                    tournament.status === 'live' &&
                                    currentRound && (
                                        <p className="small muted">
                                            {t('tournament.bye')}:{' '}
                                            {unseated.map((entry) => entry.displayName).join(', ')}
                                        </p>
                                    )}
                            </div>
                        )}
                        {tab === 'standings' && <Standings rows={data.standings} />}
                        {tab === 'entrants' && (
                            <div className="stack">
                                <Standings
                                    rows={data.entrants.map((entry) => ({
                                        playerId: entry.id,
                                        player: entry,
                                        dropped: entry.dropped,
                                        ...(data.standings.find(
                                            (row) => row.playerId === entry.id
                                        ) || {}),
                                    }))}
                                />
                                {canEdit && (
                                    <Button onClick={() => setSheet('entrants')}>
                                        {t('tournament.manage')}
                                    </Button>
                                )}
                            </div>
                        )}

                        {canEdit && (
                            <div className="stack">
                                <Button variant="ghost" onClick={() => setSheet('edit')}>
                                    {t('common.edit')}
                                </Button>
                                {data.rounds.length === 0 && (
                                    <Button variant="ghost" onClick={remove}>
                                        {t('common.delete')}
                                    </Button>
                                )}
                            </div>
                        )}

                        {canEdit && (
                            <>
                                <RecordGameSheet
                                    open={sheet === 'table'}
                                    leaderboards={[leaderboard]}
                                    placePlayers={unseated.length ? unseated : activeEntrants}
                                    tournament={tournament}
                                    nextTable={(currentRound?.games.length || 0) + 1}
                                    allowPending
                                    onClose={() => setSheet(null)}
                                    onSaved={() => {
                                        setSheet(null);
                                        state.reload();
                                    }}
                                />
                                <EntrantsSheet
                                    open={sheet === 'entrants'}
                                    data={data}
                                    onClose={() => setSheet(null)}
                                    onChanged={(next) => state.setData(next)}
                                />
                                <TournamentForm
                                    open={sheet === 'edit'}
                                    leaderboard={leaderboard}
                                    tournament={tournament}
                                    onClose={() => setSheet(null)}
                                    onSaved={(next) => {
                                        state.setData(next);
                                        setSheet(null);
                                    }}
                                />
                            </>
                        )}
                    </div>
                );
            }}
        </Loadable>
    );
};

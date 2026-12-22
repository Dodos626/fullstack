import { useState } from 'react';
import styles from './RecordGameSheet.module.css';
import { Sheet } from '../components/Sheet';
import { Avatar, Button, ErrorBox, useToast } from '../components/ui';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useSubmit } from './useSubmit';
import { whenOpen } from './whenOpen';
import { MatchGames } from './record/MatchGames';
import { matchComplete, matchScore, resultSummary } from './record/state';
import { Details } from './record/Details';
import { useGames } from '../games/GamesContext';
import { useApi } from '../hooks/useApi';
import { StepBar } from '../components/Steps';
import { MetaValue } from '../components/MetaValue';
import { tournamentColors } from '../games/tournamentDetails';
import { firstNameOf } from '../games/players';
import { Icon } from '../components/Icon';

// Result of a paired 1v1 tournament table. Best of 1 (and Flesh and Blood, always a
// single game) is one tap: who won, or a draw. Best of 3 or 5 records the winner of each
// game; players keep their decks for the whole match.
// `report`: a player at the table reports it for the opponent to confirm.
// `needsWinner`: elimination matches can't be drawn; someone has to advance.
const MatchResultSheetBody = ({
    open,
    game,
    leaderboard,
    rounds = [],
    bestOf = 1,
    report,
    needsWinner,
    lifeResult,
    onLifeCounter,
    onClose,
    onSaved,
}) => {
    const { t } = useI18n();
    const toast = useToast();
    const { gameFields, participantFields } = useGames();
    const gFields = gameFields(leaderboard);
    const pFields = participantFields(leaderboard).filter(
        (field) => !field.shapes || field.shapes.includes('1v1')
    );
    const suggestions = useApi(`/scoreboard/leaderboards/${leaderboard.id}/suggestions`);
    // A life counter result is complete: start at the recap.
    const [step, setStep] = useState(lifeResult ? 2 : 0);
    const [results, setResults] = useState(() =>
        lifeResult && !lifeResult.games
            ? game.participants.map((entry) =>
                  lifeResult.draw
                      ? 'draw'
                      : lifeResult.placements?.[entry.playerId] === 1
                        ? 'win'
                        : 'loss'
              )
            : game.participants.map((entry) => entry.result)
    );
    const [details, setDetails] = useState(() => {
        const carried = leaderboard.gameType === 'mtg' ? tournamentColors(game, rounds) : {};
        return {
            shape: '1v1',
            meta: game.meta || {},
            participantMeta: Object.fromEntries(
                game.participants.map((entry) => [
                    entry.playerId,
                    {
                        ...(entry.meta || {}),
                        ...(carried[entry.playerId] ? { colors: carried[entry.playerId] } : {}),
                        // Decks picked at the table in the life counter.
                        ...(lifeResult?.participantMeta?.[entry.playerId] || {}),
                    },
                ])
            ),
            prefilled: Object.fromEntries(Object.keys(carried).map((id) => [id, true])),
            cleared: {},
            scores: {},
        };
    });
    const updateDetails = (patch) =>
        setDetails((current) => ({
            ...current,
            ...(typeof patch === 'function' ? patch(current) : patch),
        }));
    const [a, b] = game.participants;
    const players = [a.player, b.player];
    const [match, setMatch] = useState(() => {
        if (lifeResult?.games) {
            return { games: lifeResult.games, matchEnded: Boolean(lifeResult.matchEnded) };
        }
        const games = game.meta?.games || [];
        const flipped = game.meta?.sides && game.meta.sides[0] !== a.playerId;
        return {
            games: flipped
                ? games.map((entry) => (entry === 'a' ? 'b' : entry === 'b' ? 'a' : entry))
                : games,
            matchEnded: Boolean(game.meta?.ended),
        };
    });

    // Same body for saving a result and for undoing it back to a pending table.
    const bodyFor = (status, { results = [], games, ended } = {}) => ({
        shape: '1v1',
        status,
        round: game.round,
        tableNumber: game.tableNumber,
        playedAt: game.playedAt,
        notes: game.notes || '',
        meta: {
            ...Object.fromEntries(
                Object.entries(details.meta).filter(
                    ([key]) => !['games', 'sides', 'bestOf', 'ended'].includes(key)
                )
            ),
            ...(games ? { games, ...(ended ? { ended: true } : {}) } : {}),
        },
        participants: [a, b].map((entry, index) => ({
            playerId: entry.playerId,
            result: results[index] ?? null,
            score: null,
            meta: details.participantMeta[entry.playerId] || {},
        })),
    });

    const undo = async () => {
        try {
            const restored = await api.put(`/scoreboard/games/${game.id}`, bodyFor('pending'));
            toast(t('quick.resultUndone'));
            onSaved?.(restored);
        } catch (caught) {
            (toast.error ?? toast)(caught.message);
        }
    };

    const { busy, error, run } = useSubmit(async (body) => {
        if (report) {
            const saved = await api.post(`/scoreboard/games/${game.id}/report`, body);
            toast(t('report.sent'));
            onSaved?.(saved);
            return;
        }
        const saved = await api.put(`/scoreboard/games/${game.id}`, body);
        toast(t('game.recorded'), {
            actions: [{ label: t('quick.undo'), icon: 'undo', onClick: undo }],
        });
        onSaved?.(saved);
    });

    const name = (entry) => firstNameOf(entry.player);
    const single = (next) => {
        setResults(next);
        setStep(1);
    };
    const score = matchScore(match.games, bestOf);
    const level = score.wins[0] === score.wins[1];
    const ready =
        bestOf > 1
            ? matchComplete(match, bestOf) && !(needsWinner && level)
            : results.every(Boolean) && !(needsWinner && results[0] === 'draw');
    const steps = [
        { id: 'result', label: t('game.result'), ready },
        { id: 'details', label: t('game.details'), ready: true, optional: true },
        { id: 'recap', label: t('steps.recap'), ready },
    ];
    const summary =
        bestOf > 1
            ? resultSummary({ ...match, players, shape: '1v1' }, t, { bestOf })
            : results[0] === 'draw'
              ? t('game.draw')
              : t('structure.wins', { name: name(results[0] === 'win' ? a : b) });
    const save = () =>
        run(
            bodyFor(
                'completed',
                bestOf > 1
                    ? { games: match.games, ended: !matchScore(match.games, bestOf).finished }
                    : { results }
            )
        );

    return (
        <Sheet
            open={open}
            title={`${report ? `${t('report.title')} · ` : ''}${t('game.table')} ${game.tableNumber ?? ''}`}
            onClose={onClose}
            footer={
                <>
                    <span className={`${styles.summary} ${ready ? styles.summaryReady : ''}`}>
                        {ready
                            ? summary
                            : needsWinner && level && match.matchEnded
                              ? t('elim.needsWinner')
                              : t('quick.statusGame', { n: match.games.length + 1 })}
                    </span>
                    <Button disabled={busy} onClick={() => (step ? setStep(step - 1) : onClose())}>
                        {t(step ? 'steps.back' : 'common.cancel')}
                    </Button>
                    {step === 1 && (
                        <Button variant="ghost" onClick={() => setStep(2)}>
                            {t('steps.skip')}
                        </Button>
                    )}
                    <Button
                        variant="primary"
                        disabled={busy || !ready}
                        onClick={() => (step === 2 ? save() : setStep(step + 1))}
                    >
                        {busy
                            ? t('common.saving')
                            : step !== 2
                              ? t('steps.next')
                              : report
                                ? t('report.send')
                                : t('game.saveResult')}
                    </Button>
                </>
            }
        >
            <div className="stack-lg">
                <ErrorBox error={error} />
                <StepBar
                    steps={steps}
                    current={step}
                    onGo={(next) => {
                        if (!busy && (next === 0 || ready)) setStep(next);
                    }}
                />
                {report && <p className="small muted">{t('report.hint')}</p>}
                {step === 0 && onLifeCounter && (
                    <Button onClick={onLifeCounter}>
                        <Icon name="heart" />
                        {t('life.openCounter')}
                    </Button>
                )}
                {step === 1 && (
                    <Details
                        state={{ ...details, players }}
                        update={updateDetails}
                        leaderboard={leaderboard}
                        gFields={gFields}
                        pFields={pFields}
                        suggestions={suggestions.data || {}}
                    />
                )}
                {step === 2 && (
                    <div className="stack">
                        <strong>{summary}</strong>
                        {players.map((player) => (
                            <div key={player.id} className="stack">
                                <strong>{player.displayName}</strong>
                                {pFields
                                    .filter(
                                        (field) =>
                                            details.participantMeta[player.id]?.[field.key] != null
                                    )
                                    .map((field) => (
                                        <MetaValue
                                            key={field.key}
                                            field={field}
                                            value={details.participantMeta[player.id][field.key]}
                                        />
                                    ))}
                            </div>
                        ))}
                        {gFields
                            .filter((field) => details.meta[field.key] != null)
                            .map((field) => (
                                <MetaValue
                                    key={field.key}
                                    field={field}
                                    value={details.meta[field.key]}
                                />
                            ))}
                    </div>
                )}
                {step === 0 &&
                    (bestOf > 1 ? (
                        <MatchGames
                            state={{ ...match, players }}
                            update={(patch) => setMatch((current) => ({ ...current, ...patch }))}
                            bestOf={bestOf}
                            detailFor={() => ''}
                        />
                    ) : (
                        <>
                            <div className={styles.matchHead}>
                                <span>
                                    <Avatar player={a.player} size="large" />
                                    <strong>{a.player?.displayName}</strong>
                                </span>
                                <span className="muted">vs</span>
                                <span>
                                    <Avatar player={b.player} size="large" />
                                    <strong>{b.player?.displayName}</strong>
                                </span>
                            </div>
                            <div className={styles.scoreGrid}>
                                {[
                                    [
                                        ['win', 'loss'],
                                        t('report.seatWins', { seat: 1, name: name(a) }),
                                    ],
                                    !needsWinner && [['draw', 'draw'], t('game.draw')],
                                    [
                                        ['loss', 'win'],
                                        t('report.seatWins', { seat: 2, name: name(b) }),
                                    ],
                                ]
                                    .filter(Boolean)
                                    .map(([results, text]) => (
                                        <button
                                            key={results.join('-')}
                                            type="button"
                                            disabled={busy}
                                            className={styles.scoreOption}
                                            onClick={() => single(results)}
                                        >
                                            <span>{text}</span>
                                        </button>
                                    ))}
                            </div>
                        </>
                    ))}
            </div>
        </Sheet>
    );
};

export const MatchResultSheet = whenOpen(MatchResultSheetBody);

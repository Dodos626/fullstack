import { useEffect, useRef, useState } from 'react';
import styles from './RecordGameSheet.module.css';
import { Sheet } from '../components/Sheet';
import { Button, Chip, ChipRow, Segmented, useToast } from '../components/ui';
import { MetaFields, findCatalogGame } from './MetaFields';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { useSubmit } from './useSubmit';
import { useApi } from '../hooks/useApi';
import { whenOpen } from './whenOpen';
import { Icon } from '../components/Icon';
import { metaSummary } from '../components/MetaValue';
import { getPresentation } from '../games/presentation';
import {
    LAST_KEY,
    buildBody,
    initialState,
    lastLeaderboard,
    missingStep,
    rematchState,
    resultSummary,
    startMode,
} from './record/state';
import { ResultPicker } from './record/ResultPicker';
import { PlayerPicker } from './record/PlayerPicker';
import { Details, MoreFields } from './record/Details';
import { isDue, markSeen, readTips, useTips } from '../tour/storage';

// One-time hint for a first game; closes for good on ✕ or after the first save.
const RecordTip = () => {
    const { t } = useI18n();
    const tips = useTips();

    if (!isDue(tips, 'record')) {
        return null;
    }

    return (
        <div className={styles.tip} role="note">
            <Icon name="sparkles" size={18} />
            <span className="grow">{t('tour.recordTip')}</span>
            <button
                type="button"
                className={styles.tipClose}
                onClick={() => markSeen('record')}
                aria-label={t('common.close')}
            >
                <Icon name="x" size={16} />
            </button>
        </div>
    );
};

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const RecordGameSheetBody = ({
    open,
    leaderboards,
    initialLeaderboardId,
    placePlayers,
    tournament,
    nextTable,
    game,
    allowPending,
    rematch,
    onClose,
    onSaved,
    onRematch,
}) => {
    const { t, label } = useI18n();
    const { getGame, getFormat, gameFields, participantFields } = useGames();
    const toast = useToast();
    const resultRef = useRef(null);
    const [jump, setJump] = useState(false);
    const [state, setState] = useState(() => {
        const start = initialState(
            game,
            game
                ? leaderboards[0]
                : leaderboards.find(
                      (entry) => entry.id === (rematch?.leaderboardId ?? initialLeaderboardId)
                  ) || lastLeaderboard(leaderboards),
            Boolean(tournament)
        );
        return rematch && !game ? rematchState(start, rematch) : start;
    });
    // Accepts a patch object, or a function of the current state returning one.
    const update = (patch) =>
        setState((current) => ({
            ...current,
            ...(typeof patch === 'function' ? patch(current) : patch),
        }));
    const [detailsOpen, setDetailsOpen] = useState(game?.status === 'completed');
    const [suggestions, setSuggestions] = useState({});
    const recent = useApi(
        !game && !tournament && state.leaderboardId
            ? `/scoreboard/leaderboards/${state.leaderboardId}/recent`
            : null
    );
    const leaderboard =
        leaderboards.find((entry) => entry.id === state.leaderboardId) || leaderboards[0];
    const format = leaderboard ? getFormat(leaderboard.gameType, leaderboard.format) : null;
    const gFields = gameFields(leaderboard);
    const pFields = participantFields(leaderboard);
    const definition = getGame(leaderboard?.gameType);
    const catalogGame = findCatalogGame(definition?.catalog, state.meta.title);
    // Board games record each player's end score, named after the chosen title.
    const scoreLabel = definition?.score
        ? label(catalogGame?.score || definition.score.label)
        : null;

    useEffect(() => {
        if (!open || !leaderboard?.id) {
            return;
        }
        api.get(`/scoreboard/leaderboards/${leaderboard.id}/suggestions`)
            .then(setSuggestions)
            .catch(() => setSuggestions({}));
    }, [open, leaderboard?.id]);

    // Once the lineup is complete, bring the result step into view.
    useEffect(() => {
        if (jump && resultRef.current) {
            resultRef.current.scrollIntoView({
                behavior: reducedMotion() ? 'auto' : 'smooth',
                block: 'start',
            });
            setJump(false);
        }
    }, [jump, state.players.length]);

    const lastLineup = recent.data?.lineups?.[0];
    const expected =
        state.shape === '1v1' ? 2 : state.shape === 'coop' ? null : lastLineup?.players.length;

    const togglePlayer = (player) => {
        if (state.players.some((entry) => entry.id === player.id)) {
            const placements = { ...state.placements };
            delete placements[player.id];
            update({
                players: state.players.filter((entry) => entry.id !== player.id),
                placements,
            });
            return;
        }
        const remembered = recent.data?.lastMeta?.[player.id];
        const usePrevious = remembered && !state.participantMeta[player.id];
        // 1v1 has room for two: a third pick replaces the second player.
        const players =
            state.shape === '1v1' && state.players.length >= 2
                ? [state.players[0], player]
                : [...state.players, player];
        update({
            players,
            placements: state.shape === '1v1' ? {} : state.placements,
            participantMeta: usePrevious
                ? { ...state.participantMeta, [player.id]: remembered }
                : state.participantMeta,
            prefilled: usePrevious ? { ...state.prefilled, [player.id]: true } : state.prefilled,
        });
        if (expected && players.length === expected) {
            setJump(true);
        }
    };

    const addLineup = (lineup) => {
        const participantMeta = Object.fromEntries(
            lineup.players.map((player) => [
                player.id,
                state.participantMeta[player.id] || recent.data?.lastMeta?.[player.id] || {},
            ])
        );
        update({
            shape:
                lineup.shape && format?.shapes.includes(lineup.shape) ? lineup.shape : state.shape,
            players: lineup.players,
            placements: {},
            participantMeta,
            prefilled: Object.fromEntries(
                Object.entries(participantMeta)
                    .filter(([, meta]) => Object.keys(meta).length)
                    .map(([id]) => [id, true])
            ),
        });
        setJump(true);
    };

    const undo = async (saved) => {
        try {
            await api.delete(`/scoreboard/games/${saved.id}`);
            toast(t('quick.undone'));
        } catch (caught) {
            (toast.error ?? toast)(caught.message);
        }
    };

    const { busy, error, run } = useSubmit(async (status) => {
        if (state.players.length === 0) {
            throw new Error(t('game.needPlayers'));
        }
        const body = buildBody(state, status, { tournament, nextTable, game });
        const saved = game
            ? await api.put(`/scoreboard/games/${game.id}`, body)
            : await api.post('/scoreboard/games', {
                  ...body,
                  leaderboardId: leaderboard.id,
                  ...(tournament ? { tournamentId: tournament.id } : {}),
              });
        markSeen('record');
        try {
            window.localStorage.setItem(LAST_KEY, String(leaderboard.id));
        } catch {
            // Storage can be unavailable in private modes.
        }

        if (saved?.queued) {
            toast(t('quick.queued'), { duration: 5000 });
        } else if (game) {
            toast(t('game.recorded'));
        } else {
            toast(t('game.recorded'), {
                // Longer while the Undo / Rematch hint points at it.
                duration: isDue(readTips(), 'afterSave') ? 20000 : undefined,
                actions: [
                    {
                        label: t('quick.undo'),
                        icon: 'undo',
                        tour: 'undo',
                        onClick: () => undo(saved),
                    },
                    ...(onRematch && !tournament
                        ? [
                              {
                                  label: t('quick.rematch'),
                                  icon: 'repeat',
                                  onClick: () => onRematch(saved),
                              },
                          ]
                        : []),
                ],
            });
        }
        onSaved?.(saved);
    });

    if (!leaderboard) {
        return null;
    }

    const dirty = !game && state.players.length > 0;
    const hasDetails =
        pFields.length > 0 || Boolean(scoreLabel) || gFields.some((f) => !f.required);
    const missing = missingStep(state, t);
    const detailFor = (player) =>
        metaSummary(
            pFields.filter((field) => field.type === 'card'),
            state.participantMeta[player.id],
            label
        );
    const summary = !missing && resultSummary(state, t);

    return (
        <Sheet
            open={open}
            title={
                game
                    ? game.status === 'completed'
                        ? t('game.editTitle')
                        : `${t('structure.enterResult')}${game.tableNumber ? ` · ${t('game.table')} ${game.tableNumber}` : ''}`
                    : tournament
                      ? `${t('tournament.addTable')} · ${t('tournament.round', { n: Math.max(1, tournament.currentRound) })}`
                      : t('game.record')
            }
            onClose={onClose}
            confirmClose={
                dirty
                    ? {
                          title: t('quick.discardTitle'),
                          body: t('quick.discardBody'),
                          keep: t('quick.keepEditing'),
                          discard: t('quick.discard'),
                      }
                    : undefined
            }
            footer={
                <>
                    {error ? (
                        <span className={styles.footerError} role="alert">
                            {error.message || t('common.error')}
                        </span>
                    ) : (
                        <span
                            className={`${styles.summary} ${missing ? '' : styles.summaryReady}`}
                            aria-live="polite"
                        >
                            {missing || summary}
                        </span>
                    )}
                    {allowPending && (
                        <Button
                            disabled={busy || state.players.length === 0}
                            onClick={() => run('pending')}
                        >
                            {t('game.savePending')}
                        </Button>
                    )}
                    <Button
                        variant="primary"
                        disabled={busy || Boolean(missing)}
                        onClick={() => run('completed')}
                    >
                        {busy ? t('common.saving') : t('game.saveResult')}
                    </Button>
                </>
            }
        >
            <div className="stack-lg">
                {!game && <RecordTip />}
                {leaderboards.length > 1 && !game && (
                    <ChipRow>
                        {leaderboards.map((entry) => (
                            <Chip
                                key={entry.id}
                                active={entry.id === leaderboard.id}
                                aria-pressed={entry.id === leaderboard.id}
                                onClick={() =>
                                    entry.id !== leaderboard.id &&
                                    update((current) => ({
                                        leaderboardId: entry.id,
                                        shape: entry.defaultShape,
                                        placeMode: startMode(entry, Boolean(tournament)),
                                        players:
                                            entry.defaultShape === '1v1'
                                                ? current.players.slice(0, 2)
                                                : current.players,
                                        placements: {},
                                        meta: {},
                                        participantMeta: {},
                                        prefilled: {},
                                    }))
                                }
                            >
                                <Icon name={getPresentation(entry.gameType).icon} size={16} />
                                {entry.name}
                            </Chip>
                        ))}
                    </ChipRow>
                )}

                {format && format.shapes.length > 1 && (
                    <Segmented
                        label={t('game.type')}
                        value={state.shape}
                        onChange={(shape) =>
                            update((current) => ({
                                shape,
                                placements: {},
                                players:
                                    shape === '1v1' ? current.players.slice(0, 2) : current.players,
                            }))
                        }
                        options={format.shapes.map((shape) => ({
                            value: shape,
                            label: t(`shape.${shape}`),
                        }))}
                    />
                )}

                {gFields.some((field) => field.required) && (
                    <div className="stack">
                        <MetaFields
                            fields={gFields.filter((field) => field.required)}
                            value={state.meta}
                            suggestions={suggestions}
                            format={leaderboard.format}
                            onChange={(meta) => update({ meta })}
                        />
                    </div>
                )}

                <PlayerPicker
                    players={state.players}
                    placePlayers={placePlayers}
                    recent={recent.data}
                    onToggle={togglePlayer}
                    onLineup={addLineup}
                />

                {state.players.length > 0 && (
                    <div className="stack" ref={resultRef} style={{ scrollMarginTop: 8 }}>
                        <span className={styles.step}>2 · {t('game.result')}</span>
                        <ResultPicker state={state} update={update} detailFor={detailFor} />
                    </div>
                )}

                {hasDetails && state.players.length > 0 && (
                    <Details
                        state={state}
                        update={update}
                        leaderboard={leaderboard}
                        gFields={gFields}
                        pFields={pFields}
                        scoreLabel={scoreLabel}
                        suggestions={suggestions}
                        open={detailsOpen}
                        onToggle={() => setDetailsOpen(!detailsOpen)}
                    />
                )}

                <MoreFields
                    state={state}
                    update={update}
                    format={format}
                    tournament={tournament}
                    game={game}
                    nextTable={nextTable}
                />
            </div>
        </Sheet>
    );
};

export const RecordGameSheet = whenOpen(RecordGameSheetBody);

import { useEffect, useRef, useState } from 'react';
import styles from './RecordGameSheet.module.css';
import { Sheet } from '../components/Sheet';
import { Button, Field, Segmented, useToast } from '../components/ui';
import { StepBar } from '../components/Steps';
import { MetaFields, findCatalogGame } from './MetaFields';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { useSubmit } from './useSubmit';
import { useApi } from '../hooks/useApi';
import { whenOpen } from './whenOpen';
import { Icon } from '../components/Icon';
import { metaSummary } from '../components/MetaValue';
import {
    buildBody,
    initialState,
    lineupLimit,
    lineupProblem,
    missingStep,
    rematchState,
    resultSummary,
    withLifeResult,
    withScoredPlaces,
} from './record/state';
import { ResultPicker } from './record/ResultPicker';
import { MatchGames } from './record/MatchGames';
import { Recap } from './record/Recap';
import { ScoreEntry } from './record/ScoreEntry';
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

// Records (or edits) one game of one leaderboard, following that leaderboard's rules.
const RecordGameSheetBody = ({
    open,
    leaderboard,
    placePlayers,
    tournament,
    nextTable,
    game,
    allowPending,
    rematch,
    report,
    lifeResult,
    onLifeCounter,
    onClose,
    onSaved,
    onRematch,
}) => {
    const { t, label } = useI18n();
    const { getGame, getFormat, gameFields, participantFields } = useGames();
    const toast = useToast();
    const bodyRef = useRef(null);
    const [state, setState] = useState(() => {
        const start = initialState(game, leaderboard, Boolean(tournament));
        if (lifeResult) {
            return withLifeResult(start, lifeResult);
        }
        return rematch && !game ? rematchState(start, rematch) : start;
    });
    // A life counter result is complete: start at the recap (the details step opens it
    // when something is still missing).
    const [stepIndex, setStepIndex] = useState(lifeResult ? 99 : 0);
    // Accepts a patch object, or a function of the current state returning one.
    const update = (patch) =>
        setState((current) => ({
            ...current,
            ...(typeof patch === 'function' ? patch(current) : patch),
        }));
    const [suggestions, setSuggestions] = useState({});
    // Recent lineups, and each player's last deck / commander / hero to prefill.
    const recent = useApi(
        !game && leaderboard ? `/scoreboard/leaderboards/${leaderboard.id}/recent` : null
    );
    const format = leaderboard ? getFormat(leaderboard.gameType, leaderboard.format) : null;
    // Game types this game may be: the leaderboard's own (tournament tables keep theirs).
    const shapes =
        tournament || game?.tournamentId
            ? [state.shape]
            : [...new Set([...(leaderboard?.shapes || []), game?.shape].filter(Boolean))];
    const gFields = gameFields(leaderboard);
    const pFields = participantFields(leaderboard).filter(
        (field) => !field.shapes || field.shapes.includes(state.shape)
    );
    const definition = getGame(leaderboard?.gameType);
    const catalogGame = findCatalogGame(definition?.catalog, state.meta.title);
    // Board games record each player's end score, named after the chosen title.
    const scoreLabel = definition?.score
        ? label(catalogGame?.score || definition.score.label)
        : null;
    // Score-decided formats (TI4, Dune, Catan) work out the places from the points.
    const scored = Boolean(format?.scored);
    // Players without details yet get their last deck / commander / hero from this
    // leaderboard (tournament tables arrive with their players before it has loaded).
    const lastMeta = recent.data?.lastMeta;
    const carried =
        lastMeta && game?.status !== 'completed'
            ? state.players.filter(
                  (player) =>
                      lastMeta[player.id] &&
                      !Object.keys(state.participantMeta[player.id] || {}).length &&
                      !state.cleared?.[player.id]
              )
            : [];
    const withDecks = carried.length
        ? {
              ...state,
              participantMeta: {
                  ...state.participantMeta,
                  ...Object.fromEntries(carried.map((player) => [player.id, lastMeta[player.id]])),
              },
              prefilled: {
                  ...state.prefilled,
                  ...Object.fromEntries(carried.map((player) => [player.id, true])),
              },
          }
        : state;
    const resolved = scored ? withScoredPlaces(withDecks, format) : withDecks;
    // Magic 1v1 matches: best of the tournament's, the leaderboard's or the format's.
    const bestOf =
        state.shape === '1v1' && format?.bestOf
            ? Number(
                  (tournament || game?.tournamentId ? tournament?.bestOf : null) ??
                      game?.meta?.bestOf ??
                      leaderboard.pointsConfig?.bestOf ??
                      format.bestOf
              ) || 1
            : 1;

    useEffect(() => {
        if (!open || !leaderboard?.id) {
            return;
        }
        api.get(`/scoreboard/leaderboards/${leaderboard.id}/suggestions`)
            .then(setSuggestions)
            .catch(() => setSuggestions({}));
    }, [open, leaderboard?.id]);

    // Each step starts at the top of the sheet.
    useEffect(() => {
        bodyRef.current
            ?.closest('[role="dialog"]')
            ?.querySelector('[class*="body"]')
            ?.scrollTo?.(0, 0);
    }, [stepIndex]);

    // Fixed-size teams (Uprising 3v3): a new player joins the team with the fewest players.
    const teamFor = (current) => {
        if (state.shape !== 'teams' || !format?.teams) {
            return null;
        }
        const counts = Array.from({ length: format.teams.count }, (_, index) => ({
            team: index + 1,
            size: current.filter((entry) => (state.teams[entry.id] || 1) === index + 1).length,
        }));
        return counts.sort((a, b) => a.size - b.size || a.team - b.team)[0].team;
    };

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
        const team = teamFor(state.players);
        update({
            players,
            teams: team ? { ...state.teams, [player.id]: team } : state.teams,
            placements: state.shape === '1v1' ? {} : state.placements,
            participantMeta: usePrevious
                ? { ...state.participantMeta, [player.id]: remembered }
                : state.participantMeta,
            prefilled: usePrevious ? { ...state.prefilled, [player.id]: true } : state.prefilled,
            games: [],
        });
    };

    const addLineup = (lineup) => {
        const participantMeta = Object.fromEntries(
            lineup.players.map((player) => [
                player.id,
                state.participantMeta[player.id] || recent.data?.lastMeta?.[player.id] || {},
            ])
        );
        update({
            shape: lineup.shape && shapes.includes(lineup.shape) ? lineup.shape : state.shape,
            players: lineup.players,
            placements: {},
            participantMeta,
            prefilled: Object.fromEntries(
                Object.entries(participantMeta)
                    .filter(([, meta]) => Object.keys(meta).length)
                    .map(([id]) => [id, true])
            ),
            games: [],
        });
        // A full lineup goes straight on to the result.
        setStepIndex((index) => index + 1);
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
        const body = buildBody(resolved, status, { tournament, nextTable, game, bestOf });
        // A player reporting their own tournament table, for another player to confirm.
        if (report && game) {
            const sent = await api.post(`/scoreboard/games/${game.id}/report`, body);
            toast(t('report.sent'));
            onSaved?.(sent);
            return;
        }
        const saved = game
            ? await api.put(`/scoreboard/games/${game.id}`, body)
            : await api.post('/scoreboard/games', {
                  ...body,
                  leaderboardId: leaderboard.id,
                  ...(tournament ? { tournamentId: tournament.id } : {}),
              });
        markSeen('record');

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

    const missing = missingStep(resolved, t, format, { bestOf });
    const summary = !missing && resultSummary(resolved, t, { bestOf });
    const detailFor = (player) =>
        metaSummary(
            pFields.filter(
                (field) =>
                    field.type === 'card' || field.display === 'dropdown' || field.type === 'flag'
            ),
            withDecks.participantMeta[player.id],
            label
        );
    const setTeam = (player, team) =>
        update((current) => ({ teams: { ...current.teams, [player.id]: team } }));
    const requiredFields = gFields.filter((field) => field.required);
    const hasDetails =
        pFields.length > 0 || (Boolean(scoreLabel) && !scored) || gFields.some((f) => !f.required);
    const editingResult = game && game.status !== 'completed';

    // Setup only when something must be chosen first (game type, board game title).
    // Tournament tables already have their players, so they start at the result.
    const steps = [
        (shapes.length > 1 || requiredFields.length > 0) && {
            id: 'setup',
            label: t('steps.setup'),
            ready: requiredFields.every((field) => state.meta[field.key]),
        },
        !editingResult && {
            id: 'players',
            label: t('game.players'),
            ready: state.players.length > 0 && !lineupProblem(resolved, t, format),
        },
        { id: 'result', label: t('game.result'), ready: !missing },
        hasDetails && { id: 'details', label: t('game.details'), ready: true, optional: true },
        { id: 'recap', label: t('steps.recap'), ready: !missing },
    ].filter(Boolean);
    const current = Math.min(stepIndex, steps.length - 1);
    const step = steps[current];
    const goTo = (index) => setStepIndex(Math.max(0, Math.min(index, steps.length - 1)));
    const isLast = step.id === 'recap';
    const blocked =
        step.id === 'players'
            ? lineupProblem(resolved, t, format) ||
              (state.players.length ? null : t('quick.statusPickPlayers'))
            : step.id === 'setup'
              ? step.ready
                  ? null
                  : t('steps.setupNeeded')
              : step.id === 'result'
                ? missing
                : isLast
                  ? missing
                  : null;
    // Closing a life counter result goes back to the game, so nothing is lost.
    const dirty = !game && !lifeResult && state.players.length > 0;

    return (
        <Sheet
            open={open}
            title={
                report && game
                    ? `${t('report.title')}${game.tableNumber ? ` · ${t('game.table')} ${game.tableNumber}` : ''}`
                    : game
                      ? game.status === 'completed'
                          ? t('game.editTitle')
                          : `${t('structure.enterResult')}${game.tableNumber ? ` · ${t('game.table')} ${game.tableNumber}` : ''}`
                      : tournament
                        ? `${t('tournament.addTable')} · ${t('tournament.round', { n: Math.max(1, tournament.currentRound) })}`
                        : `${t('game.record')} · ${leaderboard.name}`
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
                            className={`${styles.summary} ${blocked ? '' : styles.summaryReady}`}
                            aria-live="polite"
                        >
                            {blocked ||
                                (isLast || step.id === 'result'
                                    ? summary
                                    : step.id === 'players'
                                      ? t('steps.playersReady', { n: state.players.length })
                                      : '')}
                        </span>
                    )}
                    {current > 0 ? (
                        <Button onClick={() => goTo(current - 1)}>
                            <Icon name="back" size={18} />
                            {t('steps.back')}
                        </Button>
                    ) : (
                        allowPending && (
                            <Button
                                disabled={busy || state.players.length === 0}
                                onClick={() => run('pending')}
                            >
                                {t('game.savePending')}
                            </Button>
                        )
                    )}
                    {step.optional && (
                        <Button variant="ghost" onClick={() => goTo(current + 1)}>
                            {t('steps.skip')}
                        </Button>
                    )}
                    {isLast ? (
                        <Button
                            variant="primary"
                            disabled={busy || Boolean(missing)}
                            onClick={() => run('completed')}
                        >
                            {busy
                                ? t('common.saving')
                                : report
                                  ? t('report.send')
                                  : t('game.saveResult')}
                        </Button>
                    ) : (
                        <Button
                            variant="primary"
                            disabled={Boolean(blocked)}
                            onClick={() => goTo(current + 1)}
                        >
                            {t('steps.next')}
                            <Icon name="next" size={18} />
                        </Button>
                    )}
                </>
            }
        >
            <div className="stack-lg" ref={bodyRef}>
                <StepBar steps={steps} current={current} onGo={goTo} />
                {!game && current === 0 && <RecordTip />}
                {onLifeCounter && step.id === 'result' && (
                    <Button onClick={onLifeCounter}>
                        <Icon name="heart" />
                        {t('life.openCounter')}
                    </Button>
                )}

                {step.id === 'setup' && (
                    <div className="stack">
                        {shapes.length > 1 && (
                            <Field label={t('game.type')}>
                                <Segmented
                                    value={state.shape}
                                    onChange={(shape) =>
                                        update((current) => ({
                                            shape,
                                            placements: {},
                                            tiebreak: {},
                                            games: [],
                                            players:
                                                shape === '1v1'
                                                    ? current.players.slice(0, 2)
                                                    : current.players,
                                            // Fixed-size teams: deal the players already picked in turn.
                                            ...(shape === 'teams' && format.teams
                                                ? {
                                                      teams: Object.fromEntries(
                                                          current.players.map((player, index) => [
                                                              player.id,
                                                              (index % format.teams.count) + 1,
                                                          ])
                                                      ),
                                                  }
                                                : {}),
                                        }))
                                    }
                                    options={shapes.map((shape) => ({
                                        value: shape,
                                        label: t(`shape.${shape}`),
                                    }))}
                                />
                            </Field>
                        )}
                        {requiredFields.length > 0 && (
                            <MetaFields
                                fields={requiredFields}
                                value={state.meta}
                                suggestions={suggestions}
                                format={leaderboard.format}
                                onChange={(meta) => update({ meta })}
                            />
                        )}
                    </div>
                )}

                {step.id === 'players' && (
                    <PlayerPicker
                        players={state.players}
                        placePlayers={placePlayers}
                        recent={tournament ? null : recent.data}
                        onToggle={togglePlayer}
                        onLineup={addLineup}
                        limit={lineupLimit(state.shape, format)}
                    />
                )}

                {step.id === 'result' &&
                    (scored ? (
                        <ScoreEntry
                            state={resolved}
                            update={update}
                            format={format}
                            scoreLabel={label(definition.score.short || definition.score.label)}
                            detailFor={detailFor}
                            onTeamChange={setTeam}
                        />
                    ) : bestOf > 1 && state.players.length === 2 ? (
                        <MatchGames
                            state={withDecks}
                            update={update}
                            bestOf={bestOf}
                            detailFor={detailFor}
                        />
                    ) : (
                        <ResultPicker state={withDecks} update={update} detailFor={detailFor} />
                    ))}

                {step.id === 'details' && (
                    <div className="stack">
                        <Details
                            state={withDecks}
                            update={update}
                            leaderboard={leaderboard}
                            gFields={gFields}
                            pFields={pFields}
                            scoreLabel={scored ? null : scoreLabel}
                            suggestions={suggestions}
                        />
                        <MoreFields
                            state={state}
                            update={update}
                            format={format}
                            tournament={tournament}
                            game={game}
                            nextTable={nextTable}
                        />
                    </div>
                )}

                {step.id === 'recap' && (
                    <Recap
                        state={resolved}
                        steps={steps}
                        onGo={goTo}
                        bestOf={bestOf}
                        gFields={gFields}
                        pFields={pFields}
                        scoreLabel={
                            scored ? label(definition.score.short || definition.score.label) : null
                        }
                    />
                )}
            </div>
        </Sheet>
    );
};

export const RecordGameSheet = whenOpen(RecordGameSheetBody);

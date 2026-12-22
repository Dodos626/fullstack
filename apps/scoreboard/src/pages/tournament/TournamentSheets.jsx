import { useLayoutEffect } from 'react';
import { RecordGameSheet } from '../../forms/RecordGameSheet';
import { TournamentForm } from '../../forms/TournamentForm';
import { EntrantsSheet } from '../../forms/EntrantsSheet';
import { MatchResultSheet } from '../../forms/MatchResultSheet';
import { PrizesSheet } from '../../forms/PrizesSheet';
import { ReportSheet } from '../../forms/ReportSheet';
import { reportOf } from '../../games/report';
import { useLife } from '../../life/LifeContext';

// The result sheet for one table: match results for 1v1, the full game sheet otherwise.
// `report` sends a player's report instead of saving the result. A result from the life
// counter fills it in: closing goes back to the game, saving ends it.
const ResultSheet = ({ game, data, report, needsWinner, onClose, onSaved, onLifeCounter }) => {
    const { tournament, leaderboard } = data;
    const life = useLife();
    const lifeResult = life.prefillFor(game.id);
    const { claim } = life;
    // While this sheet shows the counter's result, the Resume button stays hidden.
    useLayoutEffect(() => (lifeResult ? claim() : undefined), [lifeResult, claim]);
    const close = lifeResult
        ? () => {
              onClose();
              life.resume();
          }
        : onClose;
    const saved = lifeResult
        ? (result) => {
              life.finish();
              onSaved(result);
          }
        : onSaved;
    return game.shape === '1v1' ? (
        <MatchResultSheet
            key={game.id}
            open
            report={report}
            game={game}
            bestOf={data.structure.bestOf || 1}
            rounds={data.rounds}
            leaderboard={leaderboard}
            needsWinner={needsWinner}
            lifeResult={lifeResult}
            onLifeCounter={lifeResult ? null : onLifeCounter}
            onClose={close}
            onSaved={saved}
        />
    ) : (
        <RecordGameSheet
            key={game.id}
            open
            report={report}
            leaderboard={leaderboard}
            placePlayers={game.participants.map((entry) => entry.player)}
            game={{ ...game, leaderboard }}
            tournament={{ ...tournament, bestOf: data.structure.bestOf }}
            lifeResult={lifeResult}
            onLifeCounter={lifeResult ? null : onLifeCounter}
            onClose={close}
            onSaved={saved}
        />
    );
};

export const TournamentSheets = ({
    data,
    state,
    view: { auto, canEdit, playerId, currentRound, activeEntrants, unseated },
    sheet,
    setSheet,
    actions: { openGame, setOpenGame, reporting, setReporting, advance },
    onLifeCounter,
    canLifeCounter,
}) => {
    const { tournament, leaderboard } = data;
    const closeSheet = () => setSheet(null);
    // "Life counter" on a result sheet: only for open tables the counter can play.
    const lifeCounterFor = (game) =>
        onLifeCounter && game && game.status !== 'completed' && canLifeCounter?.(game)
            ? () => onLifeCounter(game)
            : null;
    // Elimination and playoff matches need a winner: no draw button.
    const needsWinner = (game) =>
        ['elim', 'cut'].includes(data.rounds.find((entry) => entry.round === game?.round)?.phase) &&
        game?.shape === '1v1';
    // Kept fresh by polling, so an answer from the other player shows at once.
    const reportGame =
        reporting &&
        (data.rounds
            .flatMap((round) => round.games)
            .find((game) => game.id === reporting.game.id) ||
            reporting.game);
    const reportSaved = (saved) => {
        setReporting(null);
        if (saved?.status === 'completed' && canEdit) {
            advance(saved, saved);
        }
    };
    const savedAndReplaced = (next) => {
        state.setData(next);
        closeSheet();
    };

    return (
        <>
            <ReportSheet
                key={`review-${reportGame?.id}`}
                open={reporting?.mode === 'review'}
                game={reportGame}
                mine={reportOf(reportGame)?.reportedBy === playerId}
                organiser={canEdit}
                onClose={() => setReporting(null)}
                onSaved={reportSaved}
                onReport={() => setReporting({ ...reporting, mode: 'report' })}
                onEdit={() => {
                    setOpenGame(reportGame);
                    setReporting(null);
                }}
            />
            {reporting?.mode === 'report' && (
                <ResultSheet
                    game={reportGame}
                    data={data}
                    report
                    needsWinner={needsWinner(reportGame)}
                    onLifeCounter={lifeCounterFor(reportGame)}
                    onClose={() => setReporting(null)}
                    onSaved={reportSaved}
                />
            )}

            {canEdit && (
                <>
                    <RecordGameSheet
                        open={sheet === 'table'}
                        leaderboard={leaderboard}
                        placePlayers={unseated.length ? unseated : activeEntrants}
                        tournament={{ ...tournament, bestOf: data.structure.bestOf }}
                        nextTable={(currentRound?.games.length || 0) + 1}
                        allowPending
                        onClose={closeSheet}
                        onSaved={closeSheet}
                    />
                    <PrizesSheet
                        open={sheet === 'prizes'}
                        tournament={tournament}
                        onClose={closeSheet}
                        onSaved={savedAndReplaced}
                    />
                    <EntrantsSheet
                        open={sheet === 'entrants'}
                        data={data}
                        onClose={closeSheet}
                        onChanged={(next) => state.setData(next)}
                    />
                    {openGame && (
                        <ResultSheet
                            game={openGame}
                            data={data}
                            needsWinner={needsWinner(openGame)}
                            onLifeCounter={lifeCounterFor(openGame)}
                            onClose={() => setOpenGame(null)}
                            onSaved={(saved) =>
                                auto || openGame.shape === '1v1'
                                    ? advance(openGame, saved)
                                    : setOpenGame(null)
                            }
                        />
                    )}
                    <TournamentForm
                        open={sheet === 'edit'}
                        leaderboard={leaderboard}
                        tournament={tournament}
                        structure={data.structure}
                        onClose={closeSheet}
                        onSaved={savedAndReplaced}
                    />
                </>
            )}
        </>
    );
};

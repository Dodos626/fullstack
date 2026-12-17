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

// Result of a paired 1v1 tournament table. Best of 1 (and Flesh and Blood, always a
// single game) is one tap: who won, or a draw. Best of 3 or 5 records the winner of each
// game; players keep their decks for the whole match.
// `report`: a player at the table reports it for the opponent to confirm.
// `needsWinner`: elimination matches can't be drawn; someone has to advance.
const MatchResultSheetBody = ({
    open,
    game,
    bestOf = 1,
    report,
    needsWinner,
    onClose,
    onSaved,
}) => {
    const { t } = useI18n();
    const toast = useToast();
    const [a, b] = game.participants;
    const players = [a.player, b.player];
    const [match, setMatch] = useState(() => {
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
                Object.entries(game.meta || {}).filter(
                    ([key]) => !['games', 'sides', 'bestOf', 'ended'].includes(key)
                )
            ),
            ...(games ? { games, ...(ended ? { ended: true } : {}) } : {}),
        },
        participants: [a, b].map((entry, index) => ({
            playerId: entry.playerId,
            result: results[index] ?? null,
            score: null,
            meta: entry.meta || {},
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

    const name = (entry) => entry.player?.firstName || entry.player?.displayName;
    const single = (results) => run(bodyFor('completed', { results }));
    const score = matchScore(match.games, bestOf);
    const level = score.wins[0] === score.wins[1];
    const ready = matchComplete(match, bestOf) && !(needsWinner && level);

    return (
        <Sheet
            open={open}
            title={`${report ? `${t('report.title')} · ` : ''}${t('game.table')} ${game.tableNumber ?? ''}`}
            onClose={onClose}
            footer={
                bestOf > 1 ? (
                    <>
                        <span className={`${styles.summary} ${ready ? styles.summaryReady : ''}`}>
                            {ready
                                ? resultSummary({ ...match, players, shape: '1v1' }, t, { bestOf })
                                : needsWinner && level && match.matchEnded
                                  ? t('elim.needsWinner')
                                  : t('quick.statusGame', { n: match.games.length + 1 })}
                        </span>
                        <Button onClick={onClose}>{t('common.cancel')}</Button>
                        <Button
                            variant="primary"
                            disabled={busy || !ready}
                            onClick={() =>
                                run(
                                    bodyFor('completed', {
                                        games: match.games,
                                        ended: !matchScore(match.games, bestOf).finished,
                                    })
                                )
                            }
                        >
                            {busy
                                ? t('common.saving')
                                : report
                                  ? t('report.send')
                                  : t('game.saveResult')}
                        </Button>
                    </>
                ) : undefined
            }
        >
            <div className="stack-lg">
                <ErrorBox error={error} />
                {report && <p className="small muted">{t('report.hint')}</p>}
                {bestOf > 1 ? (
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
                                [['win', 'loss'], t('report.seatWins', { seat: 1, name: name(a) })],
                                !needsWinner && [['draw', 'draw'], t('game.draw')],
                                [['loss', 'win'], t('report.seatWins', { seat: 2, name: name(b) })],
                            ]
                                .filter(Boolean)
                                .map(([results, text]) => (
                                    <button
                                        key={results.join('-')}
                                        type="button"
                                        disabled={busy}
                                        className={`${styles.scoreOption} ${a.result === results[0] ? styles.scoreOptionActive : ''}`}
                                        onClick={() => single(results)}
                                    >
                                        <span>{text}</span>
                                    </button>
                                ))}
                        </div>
                        <Button variant="ghost" onClick={onClose}>
                            {t('common.cancel')}
                        </Button>
                    </>
                )}
            </div>
        </Sheet>
    );
};

export const MatchResultSheet = whenOpen(MatchResultSheetBody);

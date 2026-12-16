import { useState } from 'react';
import styles from './RecordGameSheet.module.css';
import { Sheet } from '../components/Sheet';
import { Avatar, Button, ErrorBox, useToast } from '../components/ui';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useSubmit } from './useSubmit';
import { whenOpen } from './whenOpen';

// Best-of-three match reports as used at FNM: tap the game score.
// Flesh and Blood matches are a single game, so only win / draw.
const MATCH_SCORES = [
    [2, 0],
    [2, 1],
    [1, 1],
    [1, 2],
    [0, 2],
];
const SINGLE_GAME = [
    [1, 0],
    [0, 0],
    [0, 1],
];

const MatchResultSheetBody = ({ open, game, singleGame, onClose, onSaved }) => {
    const { t } = useI18n();
    const toast = useToast();
    const [a, b] = game.participants;
    const [picked, setPicked] = useState(() =>
        Number.isFinite(a.score) && Number.isFinite(b.score) ? `${a.score}-${b.score}` : null
    );
    const options = singleGame ? SINGLE_GAME : MATCH_SCORES;

    // Same body for saving a result and for undoing it back to a pending table.
    const bodyFor = (status, scores = [], results = []) => ({
        shape: '1v1',
        status,
        round: game.round,
        tableNumber: game.tableNumber,
        playedAt: game.playedAt,
        notes: game.notes || '',
        meta: game.meta || {},
        participants: [a, b].map((entry, index) => ({
            playerId: entry.playerId,
            result: results[index] ?? null,
            score: scores[index] ?? null,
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

    const { busy, error, run } = useSubmit(async (scoreA, scoreB) => {
        const result =
            scoreA > scoreB
                ? ['win', 'loss']
                : scoreA < scoreB
                  ? ['loss', 'win']
                  : ['draw', 'draw'];
        const saved = await api.put(
            `/scoreboard/games/${game.id}`,
            bodyFor('completed', [scoreA, scoreB], result)
        );
        toast(t('game.recorded'), {
            actions: [{ label: t('quick.undo'), icon: 'undo', onClick: undo }],
        });
        onSaved?.(saved);
    });

    const name = (entry) => entry.player?.firstName || entry.player?.displayName;

    return (
        <Sheet open={open} title={`${t('game.table')} ${game.tableNumber ?? ''}`} onClose={onClose}>
            <div className="stack-lg">
                <ErrorBox error={error} />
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
                    {options.map(([scoreA, scoreB]) => {
                        const key = `${scoreA}-${scoreB}`;
                        const label =
                            scoreA === scoreB
                                ? t('game.draw')
                                : t('structure.wins', {
                                      name: scoreA > scoreB ? name(a) : name(b),
                                  });
                        return (
                            <button
                                key={key}
                                type="button"
                                disabled={busy}
                                className={`${styles.scoreOption} ${picked === key ? styles.scoreOptionActive : ''}`}
                                onClick={() => {
                                    setPicked(key);
                                    run(scoreA, scoreB);
                                }}
                            >
                                {!singleGame && (
                                    <strong className="tabular">
                                        {scoreA}–{scoreB}
                                    </strong>
                                )}
                                <span>{label}</span>
                            </button>
                        );
                    })}
                </div>
                <Button variant="ghost" onClick={onClose}>
                    {t('common.cancel')}
                </Button>
            </div>
        </Sheet>
    );
};

export const MatchResultSheet = whenOpen(MatchResultSheetBody);

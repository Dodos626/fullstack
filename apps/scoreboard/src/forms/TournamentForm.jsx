import { useState } from 'react';
import { Sheet } from '../components/Sheet';
import { Button, Chip, ErrorBox, Field, Input, Select, Textarea, useToast } from '../components/ui';
import { PlayerSearch } from './PlayerSearch';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { useSubmit } from './useSubmit';
import { useApi } from '../hooks/useApi';
import { whenOpen } from './whenOpen';

const TournamentFormBody = ({
    open,
    leaderboard,
    tournament,
    placePlayers: givenPlayers,
    onClose,
    onSaved,
}) => {
    const { t, label, formatDate } = useI18n();
    const { getGame } = useGames();
    const toast = useToast();
    const clubPlayers = useApi(givenPlayers ? null : '/scoreboard/players');
    const kinds = getGame(leaderboard?.gameType)?.tournamentKinds || [];
    const [form, setForm] = useState(() =>
        tournament
            ? {
                  name: tournament.name,
                  kind: tournament.kind,
                  notes: tournament.notes || '',
                  players: [],
              }
            : {
                  name: `${leaderboard.name} · ${formatDate(new Date())}`,
                  kind: kinds[0]?.id || '',
                  notes: '',
                  players: [],
              }
    );

    const { busy, error, run } = useSubmit(async () => {
        const saved = tournament
            ? await api.patch(`/scoreboard/tournaments/${tournament.id}`, {
                  name: form.name,
                  kind: form.kind,
                  notes: form.notes,
              })
            : await api.post('/scoreboard/tournaments', {
                  leaderboardId: leaderboard.id,
                  name: form.name,
                  kind: form.kind,
                  notes: form.notes,
                  playerIds: form.players.map((player) => player.id),
              });
        toast(t('common.save'));
        onSaved?.(saved);
    });

    const placePlayers = givenPlayers || clubPlayers.data || [];
    const selected = new Set(form.players.map((player) => player.id));
    const toggle = (player) =>
        setForm({
            ...form,
            players: selected.has(player.id)
                ? form.players.filter((entry) => entry.id !== player.id)
                : [...form.players, player],
        });
    const pool = [
        ...placePlayers,
        ...form.players.filter((player) => !placePlayers.some((entry) => entry.id === player.id)),
    ];

    return (
        <Sheet
            open={open}
            title={tournament ? t('common.edit') : t('tournament.create')}
            onClose={onClose}
            footer={
                <>
                    <Button onClick={onClose}>{t('common.cancel')}</Button>
                    <Button variant="primary" type="submit" form="tournament-form" disabled={busy}>
                        {busy ? t('common.saving') : t('common.save')}
                    </Button>
                </>
            }
        >
            <form
                id="tournament-form"
                className="stack"
                onSubmit={(event) => {
                    event.preventDefault();
                    run();
                }}
            >
                <ErrorBox error={error} />
                <Field label={t('tournament.name')}>
                    <Input
                        value={form.name}
                        onChange={(event) => setForm({ ...form, name: event.target.value })}
                        required
                        minLength={2}
                        maxLength={120}
                    />
                </Field>
                <Field label={t('tournament.kind')}>
                    <Select
                        value={form.kind}
                        onChange={(event) => setForm({ ...form, kind: event.target.value })}
                    >
                        {kinds.map((kind) => (
                            <option key={kind.id} value={kind.id}>
                                {label(kind.name)}
                            </option>
                        ))}
                    </Select>
                </Field>
                {!tournament && (
                    <div className="stack">
                        <span className="small" style={{ fontWeight: 600 }}>
                            {t('tournament.pickEntrants')} · {form.players.length}
                        </span>
                        <div className="row-wrap">
                            <Chip
                                onClick={() =>
                                    setForm({
                                        ...form,
                                        players:
                                            selected.size === placePlayers.length
                                                ? []
                                                : placePlayers,
                                    })
                                }
                            >
                                {t('common.all')}
                            </Chip>
                            {pool.map((player) => (
                                <Chip
                                    key={player.id}
                                    active={selected.has(player.id)}
                                    onClick={() => toggle(player)}
                                >
                                    {player.displayName}
                                </Chip>
                            ))}
                        </div>
                        <PlayerSearch exclude={selected} onPick={toggle} />
                    </div>
                )}
                <Field label={t('common.notes')}>
                    <Textarea
                        value={form.notes}
                        onChange={(event) => setForm({ ...form, notes: event.target.value })}
                        maxLength={2000}
                    />
                </Field>
            </form>
        </Sheet>
    );
};

export const TournamentForm = whenOpen(TournamentFormBody);

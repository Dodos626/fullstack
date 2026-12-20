import { useState } from 'react';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { api } from '../api/client';
import { Button, Card, Empty, Field, Input, Loadable, Segmented, useToast } from './ui';
import { FormSheet } from '../forms/FormSheet';
import { MetaFields } from '../forms/MetaFields';
import { useSubmit } from '../forms/useSubmit';

const DeckForm = ({ playerId, deck, onClose }) => {
    const { t, label } = useI18n();
    const { participantFields, getGame, getFormat } = useGames();
    const [form, setForm] = useState(
        deck || { gameType: 'mtg', format: 'commander', name: '', meta: {}, archived: false }
    );
    const fields = participantFields(form).filter((f) =>
        ['commander', 'partner', 'hero', 'colors'].includes(f.key)
    );
    const { busy, error, run } = useSubmit(async () => {
        const path = `/scoreboard/players/${playerId}/decks`;
        await (deck ? api.put(`${path}/${deck.id}`, form) : api.post(path, form));
        onClose();
    });
    return (
        <FormSheet
            open
            title={t(deck ? 'decks.edit' : 'decks.add')}
            onClose={onClose}
            onSubmit={run}
            busy={busy}
            error={error}
        >
            {!deck && (
                <Field label={t('leaderboard.game')}>
                    <Segmented
                        value={form.gameType}
                        onChange={(gameType) =>
                            setForm({
                                ...form,
                                gameType,
                                format: gameType === 'mtg' ? 'commander' : 'cc',
                                meta: {},
                            })
                        }
                        options={[
                            { value: 'mtg', label: t('decks.magicCommander') },
                            { value: 'fab', label: label(getGame('fab')?.name) },
                        ]}
                    />
                </Field>
            )}
            {!deck && form.gameType === 'fab' && (
                <Field label={t('leaderboard.format')}>
                    <Segmented
                        value={form.format}
                        onChange={(format) => setForm({ ...form, format, meta: {} })}
                        options={['cc', 'blitz'].map((value) => ({
                            value,
                            label: label(getFormat('fab', value)?.name),
                        }))}
                    />
                </Field>
            )}
            <Field label={t('decks.nickname')} hint={t('decks.nicknameHint')}>
                <Input
                    value={form.name}
                    maxLength={120}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
            </Field>
            <MetaFields
                fields={fields}
                value={form.meta}
                format={form.format}
                onChange={(meta) => setForm({ ...form, meta })}
            />
        </FormSheet>
    );
};

export const PlayerDecks = ({ player }) => {
    const { t, label } = useI18n();
    const { getFormat } = useGames();
    const state = useApi(`/scoreboard/players/${player.id}/decks`);
    const [editing, setEditing] = useState(null);
    const [showArchived, setShowArchived] = useState(false);
    const [busy, setBusy] = useState(false);
    const toast = useToast();
    const archive = async (deck) => {
        setBusy(true);
        try {
            await api.put(`/scoreboard/players/${player.id}/decks/${deck.id}`, {
                ...deck,
                archived: !deck.archived,
            });
        } catch (error) {
            toast.error(error);
        } finally {
            setBusy(false);
        }
    };
    return (
        <Loadable state={state}>
            {(data) => (
                <div className="stack" data-tour="playerDecks">
                    {data.canManage && (
                        <Button
                            data-tour="addDeck"
                            variant="primary"
                            onClick={() => setEditing({})}
                        >
                            {t('decks.add')}
                        </Button>
                    )}
                    {!data.decks.some((deck) => !deck.archived) && (
                        <Empty icon="cards">
                            {t(data.decks.length ? 'decks.noActive' : 'decks.empty')}
                        </Empty>
                    )}
                    {data.decks
                        .filter((deck) => showArchived || !deck.archived)
                        .map((deck) => (
                            <Card key={deck.id} className="stack">
                                <strong>
                                    {deck.label || deck.name}
                                    {deck.archived ? ` · ${t('decks.archived')}` : ''}
                                </strong>
                                <span className="small muted">
                                    {label(getFormat(deck.gameType, deck.format)?.name)}
                                    {deck.name &&
                                        ` · ${[deck.meta.commander || deck.meta.hero, deck.meta.partner].filter(Boolean).join(' + ')}`}
                                </span>
                                <span>
                                    {t('decks.winsN', { n: deck.wins })} ·{' '}
                                    {t('decks.matchesN', { n: deck.games })} ·{' '}
                                    {t('decks.winRate', { n: deck.winRate })}
                                </span>
                                {deck.games < 3 && (
                                    <span className="small muted">{t('decks.smallSample')}</span>
                                )}
                                {data.canManage && (
                                    <div className="row-wrap">
                                        <Button onClick={() => setEditing(deck)}>
                                            {t('common.edit')}
                                        </Button>
                                        <Button disabled={busy} onClick={() => archive(deck)}>
                                            {t(deck.archived ? 'decks.restore' : 'decks.archive')}
                                        </Button>
                                    </div>
                                )}
                            </Card>
                        ))}
                    {data.decks.some((deck) => deck.archived) && (
                        <Button variant="ghost" onClick={() => setShowArchived(!showArchived)}>
                            {t(showArchived ? 'decks.hideArchived' : 'decks.showArchived')}
                        </Button>
                    )}
                    {editing && (
                        <DeckForm
                            key={editing.id || 'new'}
                            playerId={player.id}
                            deck={editing.id ? editing : null}
                            onClose={() => setEditing(null)}
                        />
                    )}
                </div>
            )}
        </Loadable>
    );
};

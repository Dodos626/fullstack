import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { api } from '../api/client';
import { Button, Card, Empty, Field, Input, Loadable, Select, useToast } from './ui';
import { Icon } from './Icon';
import { FormSheet } from '../forms/FormSheet';
import { MetaFields } from '../forms/MetaFields';
import { useSubmit } from '../forms/useSubmit';

// "mtg:commander" ⇄ { gameType, format } for the single game-and-format picker.
const formatKey = (gameType, format) => `${gameType}:${format}`;

// What a deck is, besides its nickname: commander + partner, hero, deck name, faction…
export const deckIdentity = (deck, deckRules) =>
    (deckRules(deck.gameType, deck.format)?.label || [])
        .map((key) => deck.meta?.[key])
        .filter(Boolean)
        .join(' + ');

export const DeckForm = ({ playerId, deck, onClose }) => {
    const { t, label } = useI18n();
    const { participantFields, deckRules, deckFormats } = useGames();
    const [first] = deckFormats();
    const [form, setForm] = useState(
        deck || {
            gameType: first?.game.id,
            format: first?.format.id,
            name: '',
            link: '',
            meta: {},
            archived: false,
        }
    );
    const rules = deckRules(form.gameType, form.format);
    const fields = participantFields(form).filter((field) => rules?.fields.includes(field.key));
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
                <Field label={t('decks.gameFormat')}>
                    <Select
                        value={formatKey(form.gameType, form.format)}
                        onChange={(event) => {
                            const [gameType, format] = event.target.value.split(':');
                            setForm({ ...form, gameType, format, meta: {} });
                        }}
                    >
                        {deckFormats().map(({ game, format }) => (
                            <option
                                key={formatKey(game.id, format.id)}
                                value={formatKey(game.id, format.id)}
                            >
                                {label(game.name)} · {label(format.name)}
                            </option>
                        ))}
                    </Select>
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
            <Field label={t('decks.link')} hint={t('decks.linkHint')}>
                <Input
                    type="url"
                    inputMode="url"
                    value={form.link || ''}
                    maxLength={500}
                    placeholder="https://moxfield.com/decks/…"
                    onChange={(event) => setForm({ ...form, link: event.target.value })}
                />
            </Field>
        </FormSheet>
    );
};

export const PlayerDecks = ({ player }) => {
    const { t, label } = useI18n();
    const { getFormat, deckRules } = useGames();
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
                                <Link
                                    to={`/players/${player.username}/decks/${deck.id}`}
                                    className="spread"
                                    data-tour="deckLink"
                                >
                                    <strong>
                                        {deck.label || deck.name}
                                        {deck.archived ? ` · ${t('decks.archived')}` : ''}
                                    </strong>
                                    <Icon name="arrowRight" size={18} />
                                </Link>
                                <span className="small muted">
                                    {label(getFormat(deck.gameType, deck.format)?.name)}
                                    {deck.name && ` · ${deckIdentity(deck, deckRules)}`}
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

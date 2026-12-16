import { useState } from 'react';
import { Field, Input, useToast } from '../components/ui';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useSubmit } from './useSubmit';
import { whenOpen } from './whenOpen';
import { usernameFor } from './names';
import { FormSheet } from './FormSheet';

const PlayerFormBody = ({ open, player, initialName = '', onClose, onSaved }) => {
    const { t } = useI18n();
    const toast = useToast();
    const [form, setForm] = useState(() => {
        if (player) {
            return {
                firstName: player.firstName,
                lastName: player.lastName,
                username: player.username,
            };
        }
        const [firstName = '', ...rest] = initialName.trim().split(/\s+/);
        const lastName = rest.join(' ');
        return { firstName, lastName, username: usernameFor(firstName, lastName) };
    });
    const [touched, setTouched] = useState(Boolean(player));

    const { busy, error, run } = useSubmit(async () => {
        const saved = player
            ? await api.patch(`/scoreboard/players/${player.id}`, form)
            : await api.post('/scoreboard/players', form);
        if (player) {
            toast(t('common.save'));
        }
        onClose();
        onSaved?.(saved);
    });

    const setName = (key) => (event) => {
        const next = { ...form, [key]: event.target.value };
        if (!touched) {
            next.username = usernameFor(next.firstName, next.lastName);
        }
        setForm(next);
    };

    return (
        <FormSheet
            open={open}
            title={player ? t('common.edit') : t('player.new')}
            onClose={onClose}
            onSubmit={run}
            busy={busy}
            error={error}
        >
            <Field label={t('player.firstName')}>
                <Input
                    value={form.firstName}
                    onChange={setName('firstName')}
                    required
                    maxLength={60}
                    autoComplete="off"
                    autoFocus={!player}
                />
            </Field>
            <Field label={t('player.lastName')}>
                <Input
                    value={form.lastName}
                    onChange={setName('lastName')}
                    maxLength={60}
                    autoComplete="off"
                />
            </Field>
            <Field label={t('player.username')} hint={t('player.usernameHint')}>
                <Input
                    value={form.username}
                    onChange={(event) => {
                        setTouched(true);
                        setForm({ ...form, username: event.target.value.toLowerCase() });
                    }}
                    required
                    minLength={2}
                    maxLength={40}
                    autoCapitalize="none"
                    autoCorrect="off"
                />
            </Field>
        </FormSheet>
    );
};

export const PlayerForm = whenOpen(PlayerFormBody);

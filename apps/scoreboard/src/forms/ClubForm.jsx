import { useState } from 'react';
import { whenOpen } from './whenOpen';
import { Field, Input, Textarea, useToast } from '../components/ui';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useSubmit } from './useSubmit';
import { FormSheet } from './FormSheet';

const ClubFormBody = ({ open, club, onClose, onSaved }) => {
    const { t } = useI18n();
    const toast = useToast();
    const [form, setForm] = useState(() => ({
        name: club.name,
        location: club.location || '',
        description: club.description || '',
    }));
    const { busy, error, run } = useSubmit(async () => {
        const saved = await api.patch('/scoreboard/club', form);
        toast(t('common.saved'));
        onClose();
        onSaved?.(saved);
    });

    const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

    return (
        <FormSheet
            open={open}
            title={t('place.editPlace')}
            onClose={onClose}
            onSubmit={run}
            busy={busy}
            error={error}
        >
            <Field label={t('common.name')}>
                <Input
                    value={form.name}
                    onChange={set('name')}
                    required
                    minLength={2}
                    maxLength={120}
                />
            </Field>
            <Field label={t('common.location')}>
                <Input value={form.location} onChange={set('location')} maxLength={200} />
            </Field>
            <Field label={t('common.description')}>
                <Textarea value={form.description} onChange={set('description')} maxLength={2000} />
            </Field>
        </FormSheet>
    );
};

export const ClubForm = whenOpen(ClubFormBody);

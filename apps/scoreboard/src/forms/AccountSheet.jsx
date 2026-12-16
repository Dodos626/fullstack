import { useState } from 'react';
import { Sheet } from '../components/Sheet';
import { Button, ErrorBox, Field, Input, useConfirm, useToast } from '../components/ui';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useSubmit } from './useSubmit';
import { whenOpen } from './whenOpen';

// Admin-only: give a player a login, change its password or email, or remove it.
const AccountSheetBody = ({ open, player, onClose, onSaved }) => {
    const { t } = useI18n();
    const toast = useToast();
    const confirm = useConfirm();
    const [password, setPassword] = useState('');
    const [email, setEmail] = useState(player.account?.email || '');

    const save = useSubmit(async () => {
        await api.put(`/scoreboard/players/${player.id}/account`, {
            ...(password ? { password } : {}),
            email: email || null,
        });
        toast(t('common.save'));
        onClose();
        onSaved?.();
    });

    const remove = useSubmit(async () => {
        if (
            !(await confirm({
                title: `${t('player.removeLogin')}?`,
                body: t('player.removeLoginBody'),
                confirmLabel: t('player.removeLogin'),
                danger: true,
            }))
        ) {
            return;
        }
        await api.delete(`/scoreboard/players/${player.id}/account`);
        onClose();
        onSaved?.();
    });

    return (
        <Sheet
            open={open}
            title={`${t('player.account')} · @${player.username}`}
            onClose={onClose}
            footer={
                <>
                    <Button onClick={onClose}>{t('common.cancel')}</Button>
                    <Button
                        variant="primary"
                        type="submit"
                        form="account-form"
                        disabled={save.busy}
                    >
                        {save.busy ? t('common.saving') : t('common.save')}
                    </Button>
                </>
            }
        >
            <form
                id="account-form"
                className="stack"
                onSubmit={(event) => {
                    event.preventDefault();
                    save.run();
                }}
            >
                <p className="small muted">{t('player.accountHint')}</p>
                <p>
                    <strong>
                        {player.hasAccount ? t('player.hasLogin') : t('player.noLogin')}
                    </strong>
                    {player.account?.role && (
                        <span className="muted"> · {player.account.role}</span>
                    )}
                </p>
                <ErrorBox error={save.error || remove.error} />
                <Field
                    label={player.hasAccount ? t('player.newPassword') : t('player.setPassword')}
                >
                    <Input
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        minLength={8}
                        maxLength={128}
                        required={!player.hasAccount}
                        autoComplete="new-password"
                    />
                </Field>
                <Field label={`${t('player.email')} (${t('common.optional')})`}>
                    <Input
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        autoComplete="off"
                    />
                </Field>
                {player.hasAccount && player.account?.role !== 'admin' && (
                    <Button variant="danger" disabled={remove.busy} onClick={() => remove.run()}>
                        {t('player.removeLogin')}
                    </Button>
                )}
            </form>
        </Sheet>
    );
};

export const AccountSheet = whenOpen(AccountSheetBody);

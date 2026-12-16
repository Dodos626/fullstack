import { useState } from 'react';
import { Button, Field, Input, Segmented, useConfirm, useToast } from '../components/ui';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useSubmit } from './useSubmit';
import { FormSheet } from './FormSheet';
import { whenOpen } from './whenOpen';

// Admin-only: give a player a login, choose member or admin, change the password or
// email, or remove the login.
const AccountSheetBody = ({ open, player, onClose, onSaved }) => {
    const { t } = useI18n();
    const { me } = useAuth();
    const toast = useToast();
    const confirm = useConfirm();
    const currentRole = player.account?.role;
    const siteAdmin = currentRole === 'admin';
    const self = me?.player?.id === player.id;
    const [password, setPassword] = useState('');
    const [email, setEmail] = useState(player.account?.email || '');
    const [role, setRole] = useState(
        currentRole === 'scoreboard_admin' ? 'scoreboard_admin' : 'scoreboard'
    );

    const save = useSubmit(async () => {
        await api.put(`/scoreboard/players/${player.id}/account`, {
            ...(password ? { password } : {}),
            email: email || null,
            ...(siteAdmin || self ? {} : { role }),
        });
        toast(t('common.saved'));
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
        <FormSheet
            open={open}
            title={`${t('player.account')} · @${player.username}`}
            onClose={onClose}
            onSubmit={save.run}
            busy={save.busy}
            error={save.error || remove.error}
            beforeError={
                <p>
                    <strong>
                        {player.hasAccount ? t('player.hasLogin') : t('player.noLogin')}
                    </strong>
                    {currentRole && <span className="muted"> · {t(`roles.${currentRole}`)}</span>}
                </p>
            }
        >
            {siteAdmin || self ? (
                <p className="small muted">
                    {siteAdmin ? t('roles.siteAdminHint') : t('roles.selfHint')}
                </p>
            ) : (
                <Field label={t('roles.label')} hint={t(`roles.hint.${role}`)}>
                    <Segmented
                        label={t('roles.label')}
                        value={role}
                        onChange={setRole}
                        options={[
                            { value: 'scoreboard', label: t('roles.scoreboard') },
                            { value: 'scoreboard_admin', label: t('roles.scoreboard_admin') },
                        ]}
                    />
                </Field>
            )}
            <Field
                label={player.hasAccount ? t('player.newPassword') : t('player.setPassword')}
                hint={player.hasAccount ? t('roles.passwordKeep') : undefined}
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
            {player.hasAccount && !siteAdmin && !self && (
                <Button variant="danger" disabled={remove.busy} onClick={() => remove.run()}>
                    {t('player.removeLogin')}
                </Button>
            )}
        </FormSheet>
    );
};

export const AccountSheet = whenOpen(AccountSheetBody);

import { useState } from 'react';
import { Button, Card, useToast } from '../components/ui';
import { Icon } from '../components/Icon';
import { useI18n } from '../i18n/I18nContext';
import { pushErrorText, usePush } from './push';

const DISMISSED_KEY = 'scoreboardPushPrompt';

const dismissed = () => {
    try {
        return localStorage.getItem(DISMISSED_KEY) === 'dismissed';
    } catch {
        return false;
    }
};

// Offered to a player who joined a tournament or has a table, once per device: turning
// notifications on here is the same switch as in Account.
export const PushPrompt = () => {
    const { t, language } = useI18n();
    const toast = useToast();
    const { state, busy, toggle } = usePush(language);
    const [hidden, setHidden] = useState(dismissed);

    if (hidden || !['available', 'needsInstall'].includes(state)) {
        return null;
    }
    const dismiss = () => {
        try {
            localStorage.setItem(DISMISSED_KEY, 'dismissed');
        } catch {
            // Private mode: the prompt just shows again next time.
        }
        setHidden(true);
    };
    const enable = async () => {
        try {
            await toggle();
            dismiss();
        } catch (error) {
            toast.error(pushErrorText(error, t));
        }
    };

    return (
        <Card className="stack" data-tour="pushPrompt">
            <span className="row" style={{ gap: 8 }}>
                <Icon name="bell" size={18} />
                <strong>{t('push.prompt')}</strong>
            </span>
            {state === 'needsInstall' ? (
                <p className="small muted">{t('push.needsInstall')}</p>
            ) : (
                <p className="small muted">{t('push.body')}</p>
            )}
            <div className="row" style={{ gap: 8 }}>
                {state === 'available' && (
                    <Button variant="primary" onClick={enable} disabled={busy}>
                        {t('push.turnOn')}
                    </Button>
                )}
                <Button variant="ghost" onClick={dismiss}>
                    {t('push.notNow')}
                </Button>
            </div>
        </Card>
    );
};

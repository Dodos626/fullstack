import { Button, useToast } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { api } from '../../api/client';
import { useI18n } from '../../i18n/I18nContext';
import { useSubmit } from '../../forms/useSubmit';

// Organisers nudge every table of the current round that has no result yet. The server
// limits each table to one reminder every few minutes.
export const RemindButton = ({ tournamentId }) => {
    const { t } = useI18n();
    const toast = useToast();
    const { busy, run } = useSubmit(async () => {
        try {
            const result = await api.post(`/scoreboard/tournaments/${tournamentId}/remind`);
            if (!result.enabled) toast.error(t('push.remindOff'));
            else if (!result.tables) toast(t('push.remindedNone'));
            else toast(t('push.reminded', { n: result.tables }));
        } catch (error) {
            toast.error(error);
        }
    });
    return (
        <Button size="small" onClick={() => run()} disabled={busy} data-tour="tournamentRemind">
            <Icon name="bell" size={16} />
            {t('push.remind')}
        </Button>
    );
};

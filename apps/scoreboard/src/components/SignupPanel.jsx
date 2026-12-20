import { Link } from 'react-router-dom';
import { api, calendarUrl } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { Button, Card, useToast } from './ui';
import { Icon } from './Icon';

// Join / Leave for a draft tournament open for sign-up, or why the viewer can't.
// `signup`: { open, closesAt, entered, blocked } from the API. Calls onChanged with the
// updated tournament after joining or leaving.
export const SignupButton = ({ tournamentId, signup, busy, setBusy, onChanged, block }) => {
    const { t } = useI18n();
    const toast = useToast();
    if (signup.blocked === 'login') {
        return (
            <Link to="/account" className="small">
                {t('signup.loginToJoin')}
            </Link>
        );
    }
    // Players already in stay in when sign-up closes; the panel says so above.
    if (signup.blocked) {
        return signup.entered ? null : (
            <span className="small muted">{t(`signup.blocked.${signup.blocked}`)}</span>
        );
    }
    const change = async () => {
        setBusy?.(true);
        try {
            const path = `/scoreboard/tournaments/${tournamentId}/signup`;
            const next = await (signup.entered ? api.delete(path) : api.post(path));
            toast(t(signup.entered ? 'signup.left' : 'signup.joined'));
            onChanged?.(next);
        } catch (error) {
            toast.error(error);
        } finally {
            setBusy?.(false);
        }
    };
    return (
        <Button
            variant={signup.entered ? 'default' : 'primary'}
            block={block}
            disabled={busy}
            onClick={change}
            data-tour="signupJoin"
        >
            <Icon name={signup.entered ? 'x' : 'userPlus'} size={18} />
            {t(signup.entered ? 'signup.leave' : 'signup.join')}
        </Button>
    );
};

export const CalendarLink = ({ tournamentId }) => {
    const { t } = useI18n();
    return (
        <a className="small" href={calendarUrl(tournamentId)} download>
            <Icon name="calendar" size={16} /> {t('signup.addToCalendar')}
        </a>
    );
};

// The sign-up box on a draft tournament's page.
export const SignupPanel = ({ data, busy, setBusy, onChanged }) => {
    const { t, formatDate } = useI18n();
    const { tournament, signup } = data;
    if (tournament.status !== 'draft') return null;
    const when = (value) =>
        formatDate(value, {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
        });
    return (
        <Card className="stack" data-tour="signupPanel">
            <div className="spread">
                <strong>{t(signup.open ? 'signup.openTitle' : 'signup.closedTitle')}</strong>
                <span className="small muted">{when(tournament.startsAt)}</span>
            </div>
            {signup.open && signup.closesAt && (
                <span className="small muted">
                    {t('signup.closesAt', { when: when(signup.closesAt) })}
                </span>
            )}
            {signup.entered && <span className="small">{t('signup.youreIn')}</span>}
            <SignupButton
                tournamentId={tournament.id}
                signup={signup}
                busy={busy}
                setBusy={setBusy}
                onChanged={onChanged}
                block
            />
            {signup.open && <CalendarLink tournamentId={tournament.id} />}
        </Card>
    );
};

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styles from './pages.module.css';
import {
    Avatar,
    Button,
    Card,
    ErrorBox,
    Field,
    Input,
    Segmented,
    Spinner,
    useToast,
} from '../components/ui';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useApi } from '../hooks/useApi';
import { useTitle } from '../hooks/useTitle';
import { api } from '../api/client';
import { useSubmit } from '../forms/useSubmit';
import { BACKGROUNDS, THEMES, useTheme } from '../theme/ThemeContext';
import { Icon } from '../components/Icon';
import { replayTips, resetTips } from '../tour/storage';
import { guideDestination } from '../tour/destinations';
import { useActions } from '../actions/ActionsContext';
import { isPhone, isStandalone } from '../tour/install';
import { LATEST_VERSION, RELEASES } from '../tour/releases';
import { pushErrorText, syncPushLanguage, usePush } from '../push/push';

const ThemePicker = () => {
    const { t } = useI18n();
    const { theme, background, setTheme, setBackground } = useTheme();

    return (
        <>
            <div
                className={styles.fieldGroup}
                role="radiogroup"
                aria-label={t('auth.theme')}
                data-tour="theme"
            >
                <span className={styles.fieldLabel}>{t('auth.theme')}</span>
                <div className={styles.optionGrid}>
                    {THEMES.map((entry) => (
                        <button
                            key={entry.id}
                            type="button"
                            role="radio"
                            aria-checked={theme === entry.id}
                            className={styles.option}
                            onClick={() => setTheme(entry.id)}
                        >
                            <span className={styles.swatch} aria-hidden="true">
                                {entry.swatch.map((color) => (
                                    <span key={color} style={{ background: color }} />
                                ))}
                            </span>
                            <span>{t(`auth.themes.${entry.id}`)}</span>
                        </button>
                    ))}
                </div>
            </div>
            <div
                className={styles.fieldGroup}
                role="radiogroup"
                aria-label={t('auth.background')}
                data-tour="background"
            >
                <span className={styles.fieldLabel}>{t('auth.background')}</span>
                <div className={styles.optionGrid} data-columns="4">
                    {BACKGROUNDS.map((entry) => (
                        <button
                            key={entry}
                            type="button"
                            role="radio"
                            aria-checked={background === entry}
                            className={styles.option}
                            onClick={() => setBackground(entry)}
                        >
                            <span
                                className={styles.bgPreview}
                                data-preview={entry}
                                aria-hidden="true"
                            />
                            <span>{t(`auth.backgrounds.${entry}`)}</span>
                        </button>
                    ))}
                </div>
            </div>
        </>
    );
};

const Preferences = () => {
    const { t, language, setLanguage } = useI18n();

    return (
        <Card className="stack">
            <h2>{t('auth.appearance')}</h2>
            <ThemePicker />
            <div data-tour="language">
                <Field label={t('auth.language')}>
                    <Segmented
                        value={language}
                        onChange={setLanguage}
                        options={[
                            { value: 'el', label: 'Ελληνικά' },
                            { value: 'en', label: 'English' },
                        ]}
                    />
                </Field>
            </div>
        </Card>
    );
};

// Phone notifications for live tournaments this player is in, switched per device.
const Notifications = () => {
    const { t, language } = useI18n();
    const toast = useToast();
    const { state, busy, toggle } = usePush(language);
    useEffect(() => {
        if (state === 'on') syncPushLanguage(language);
    }, [state, language]);

    if (state === 'loading' || state === 'unsupported' || state === 'off') {
        return null;
    }
    const change = async () => {
        try {
            await toggle();
        } catch (error) {
            toast.error(pushErrorText(error, t));
        }
    };

    return (
        <Card className="stack" data-tour="notifications">
            <h2>{t('push.title')}</h2>
            <p className="small muted">{t('push.body')}</p>
            {state === 'needsInstall' && <p className="small">{t('push.needsInstall')}</p>}
            {state === 'denied' && <p className="small">{t('push.denied')}</p>}
            {(state === 'on' || state === 'available') && (
                <Button
                    variant={state === 'on' ? undefined : 'primary'}
                    disabled={busy}
                    onClick={change}
                >
                    {state === 'on' ? t('push.turnOff') : t('push.turnOn')}
                </Button>
            )}
            {state === 'on' && <p className="small muted">{t('push.onHint')}</p>}
        </Card>
    );
};

// Shown to visitors: what the club is, how to get on the board, and a quick way to
// find your own profile.
export const Welcome = ({ compact }) => {
    const { t } = useI18n();
    const [query, setQuery] = useState('');
    const term = query.trim();
    const results = useApi(term.length >= 2 ? '/scoreboard/players' : null, { q: term });

    return (
        <Card className={`stack ${styles.welcome}`}>
            <h2>{t('quick.newHere')}</h2>
            <p className={compact ? 'small' : undefined}>{t('quick.newHereBody')}</p>
            {!compact && <p className="small muted">{t('quick.newHereSteps')}</p>}
            <Field label={t('quick.findYourself')}>
                <Input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t('common.searchPlayers')}
                    autoCapitalize="none"
                />
            </Field>
            {term.length >= 2 && results.data?.length > 0 && (
                <div className="row-wrap">
                    {results.data.slice(0, 8).map((player) => (
                        <Link
                            key={player.id}
                            to={`/players/${player.username}`}
                            className={styles.findChip}
                        >
                            <Avatar player={player} />
                            {player.displayName}
                        </Link>
                    ))}
                </div>
            )}
        </Card>
    );
};

// Replays one guide even after "Skip all tips".
const Guides = () => {
    const { t } = useI18n();
    const toast = useToast();
    const navigate = useNavigate();
    const { me, canEdit, isAdmin } = useAuth();
    const { club } = useActions();
    // Replays the guide and goes to where it shows; page guides start the next time the
    // page is opened.
    const go = (ids, to) => {
        replayTips(...ids);
        if (to) {
            navigate(to);
        }
    };
    const later = (ids, message) => {
        replayTips(...ids);
        toast(t(message));
    };
    const goTo = (ids, target) => {
        const { to, note } = guideDestination(target, {
            me,
            leaderboards: club.data?.leaderboards,
            upcoming: club.data?.upcoming,
            tournaments: club.data?.tournaments,
            lastFinishedId: club.data?.lastFinishedId,
        });
        return to ? go(ids, to) : later(ids, note);
    };
    const guides = [
        { id: 'home', icon: 'trophy', run: () => go(['home'], '/') },
        { id: 'decks', icon: 'cards', run: () => goTo(['decks'], 'my-decks') },
        { id: 'stats', icon: 'chart', run: () => goTo(['stats'], 'leaderboard-stats') },
        { id: 'signup', icon: 'userPlus', run: () => goTo(['signup'], 'open-signup') },
        {
            id: 'finalResults',
            icon: 'award',
            run: () => goTo(['finalResults'], 'last-finished'),
        },
        { id: 'app', icon: 'compass', run: () => go([canEdit ? 'member' : 'visitor'], '/') },
        { id: 'account', icon: 'palette', run: () => go(['account']) },
        {
            id: 'leaderboard',
            icon: 'trophy',
            run: () => later(['leaderboard'], 'auth.guides.leaderboardNext'),
        },
        {
            id: 'profile',
            icon: 'user',
            run: () =>
                me?.player
                    ? go(['profile'], `/players/${me.player.username}`)
                    : later(['profile'], 'auth.guides.profileNext'),
        },
        { id: 'rivalry', icon: 'swords', run: () => go(['rivalry', 'rivalryResult'], '/vs') },
        canEdit && {
            id: 'lifeCounter',
            icon: 'heart',
            run: () => goTo(['lifeCounter'], 'life-counter'),
        },
        canEdit && {
            id: 'tournament',
            icon: 'flame',
            run: () => goTo(['tournament'], 'live-tournament'),
        },
        isPhone() &&
            !isStandalone() && {
                id: 'install',
                icon: 'upload',
                run: () => go(['install'], '/'),
            },
        isAdmin && {
            id: 'admin',
            icon: 'sliders',
            run: () => go(['admin'], '/'),
        },
        isAdmin && { id: 'manage', icon: 'lock', run: () => go(['manage'], '/manage') },
    ].filter(Boolean);

    return (
        <Card className="stack" data-tour="guides">
            <h2>{t('auth.tipsTitle')}</h2>
            <p className="small muted">{t('auth.tipsHint')}</p>
            <div className={styles.quickAdd}>
                {guides.map((guide) => (
                    <button
                        key={guide.id}
                        type="button"
                        className={styles.quickAddItem}
                        onClick={guide.run}
                    >
                        <Icon name={guide.icon} />
                        {t(`auth.guides.${guide.id}`)}
                    </button>
                ))}
            </div>
            <Button
                onClick={() => {
                    resetTips();
                    toast(t('auth.tipsResetDone'));
                }}
            >
                <Icon name="sparkles" />
                {t('auth.tipsReset')}
            </Button>
        </Card>
    );
};

// The installed version and what each version changed.
const About = () => {
    const { t, formatDate } = useI18n();

    return (
        <Card className="stack">
            <div className="spread">
                <h2>{t('whatsNew.versions')}</h2>
                <span className="small muted tabular">v{LATEST_VERSION}</span>
            </div>
            {[...RELEASES].reverse().map((release) => (
                <details key={release.version} open={release.version === LATEST_VERSION}>
                    <summary className="small" style={{ fontWeight: 700, cursor: 'pointer' }}>
                        {t('whatsNew.version', { version: release.version })}
                        {release.date ? ` · ${formatDate(release.date)}` : ''}
                    </summary>
                    <ul className="stack small" style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                        {release.items.map((item) => (
                            <li key={item.id}>
                                <strong>{t(`whatsNew.items.${item.id}.title`)}</strong>
                                <span className="muted">
                                    {' '}
                                    · {t(`whatsNew.items.${item.id}.body`)}
                                </span>
                            </li>
                        ))}
                    </ul>
                </details>
            ))}
        </Card>
    );
};

const PasswordForm = ({ username }) => {
    const { t } = useI18n();
    const toast = useToast();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const { busy, error, run } = useSubmit(async () => {
        try {
            await api.put('/scoreboard/me/password', { currentPassword, newPassword });
        } catch (caught) {
            throw caught.status === 400 && /current password/i.test(caught.message)
                ? new Error(t('auth.wrongPassword'))
                : caught;
        }
        setCurrentPassword('');
        setNewPassword('');
        toast(t('auth.passwordChanged'));
    });

    return (
        <Card data-tour="password">
            <form
                className="stack"
                onSubmit={(event) => {
                    event.preventDefault();
                    run();
                }}
            >
                <h2>{t('auth.changePassword')}</h2>
                <ErrorBox error={error} />
                <input type="text" autoComplete="username" hidden readOnly value={username} />
                <Field label={t('auth.currentPassword')}>
                    <Input
                        type="password"
                        value={currentPassword}
                        onChange={(event) => setCurrentPassword(event.target.value)}
                        autoComplete="current-password"
                        required
                    />
                </Field>
                <Field label={t('player.newPassword')} hint={t('auth.passwordHint')}>
                    <Input
                        type="password"
                        value={newPassword}
                        onChange={(event) => setNewPassword(event.target.value)}
                        autoComplete="new-password"
                        minLength={8}
                        maxLength={128}
                        required
                    />
                </Field>
                <Button type="submit" disabled={busy}>
                    {busy ? t('common.saving') : t('auth.changePassword')}
                </Button>
            </form>
        </Card>
    );
};

const LoginForm = () => {
    const { t } = useI18n();
    const { login } = useAuth();
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [resetMode, setResetMode] = useState(false);
    const [resetCode, setResetCode] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const toast = useToast();

    const submit = async (event) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await login(identifier, password);
        } catch {
            setError(new Error(t('auth.failed')));
        } finally {
            setBusy(false);
        }
    };

    const reset = async (event) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await api.post('/auth/reset-password', { code: resetCode.trim(), newPassword });
            setResetCode('');
            setNewPassword('');
            setResetMode(false);
            toast(t('auth.resetComplete'));
        } catch {
            setError(new Error(t('auth.resetFailed')));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card>
            {resetMode ? (
                <form className={`${styles.loginCard} stack`} onSubmit={reset}>
                    <h2>{t('auth.resetPassword')}</h2>
                    <p className="small muted">{t('auth.resetCodeHelp')}</p>
                    <ErrorBox error={error} />
                    <Field label={t('auth.resetCode')}>
                        <Input
                            value={resetCode}
                            onChange={(event) => setResetCode(event.target.value)}
                            autoComplete="one-time-code"
                            autoCapitalize="none"
                            required
                        />
                    </Field>
                    <Field label={t('player.newPassword')} hint={t('auth.passwordHint')}>
                        <Input
                            type="password"
                            value={newPassword}
                            onChange={(event) => setNewPassword(event.target.value)}
                            autoComplete="new-password"
                            minLength={8}
                            maxLength={128}
                            required
                        />
                    </Field>
                    <Button type="submit" variant="primary" block disabled={busy}>
                        {busy ? t('common.loading') : t('auth.resetPassword')}
                    </Button>
                    <Button type="button" onClick={() => setResetMode(false)}>
                        {t('common.cancel')}
                    </Button>
                </form>
            ) : (
                <form className={styles.loginCard} onSubmit={submit}>
                    <h2>{t('auth.login')}</h2>
                    <p className="small muted">{t('quick.membersLogin')}</p>
                    <ErrorBox error={error} />
                    <Field label={t('auth.identifier')}>
                        <Input
                            value={identifier}
                            onChange={(event) => setIdentifier(event.target.value)}
                            autoComplete="username"
                            autoCapitalize="none"
                            autoCorrect="off"
                            required
                        />
                    </Field>
                    <Field label={t('auth.password')}>
                        <Input
                            type="password"
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            autoComplete="current-password"
                            minLength={8}
                            required
                        />
                    </Field>
                    <Button type="submit" variant="primary" block disabled={busy}>
                        {busy ? t('common.loading') : t('auth.login')}
                    </Button>
                    <Button type="button" onClick={() => setResetMode(true)}>
                        {t('auth.forgotPassword')}
                    </Button>
                </form>
            )}
        </Card>
    );
};

export const Account = () => {
    const { t } = useI18n();
    const { loading, me, isLoggedIn, canEdit, logout } = useAuth();
    useTitle(t('nav.account'));

    if (loading) {
        return <Spinner />;
    }

    return (
        <div className="stack-lg">
            <header className={styles.hero}>
                <h1>{t('nav.account')}</h1>
            </header>

            {!isLoggedIn && <Welcome />}

            {isLoggedIn ? (
                <Card className="stack">
                    <div className="row" style={{ gap: 12 }}>
                        <Avatar player={me.player || { username: String(me.user.id) }} />
                        <div className="grow">
                            <strong>
                                {t('auth.loggedInAs', {
                                    name: me.player?.displayName || `#${me.user.id}`,
                                })}
                            </strong>
                            <span className="small muted" style={{ display: 'block' }}>
                                {t(`roles.${me.user.role}`)}
                            </span>
                        </div>
                    </div>
                    {!canEdit && <p className="small muted">{t('auth.notMember')}</p>}
                    {me.player && (
                        <Link to={`/players/${me.player.username}`} className="small">
                            {t('decks.myProfile')}
                            <Icon name="arrowRight" size={16} />
                        </Link>
                    )}
                    {me.player && (
                        <Link
                            data-tour="myDecks"
                            to={`/players/${me.player.username}?tab=decks`}
                            className="small"
                        >
                            {t('decks.myDecks')}
                            <Icon name="arrowRight" size={16} />
                        </Link>
                    )}
                    <Button onClick={logout}>{t('auth.logout')}</Button>
                </Card>
            ) : (
                <LoginForm />
            )}

            {isLoggedIn && me.player && <Notifications />}

            {isLoggedIn && canEdit && <PasswordForm username={me.player?.username || ''} />}

            <Preferences />
            <Guides />
            <About />
        </div>
    );
};

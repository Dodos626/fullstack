import { createContext, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import styles from './Layout.module.css';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useActions } from '../actions/ActionsContext';
import { GameMark } from './GameMark';
import { Icon } from './Icon';
import { OutboxBanner } from './OutboxBanner';
import { TourLauncher } from '../tour/TourLauncher';
import { Menu, Spinner } from './ui';

export const Logo = ({ size = 32 }) => (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className={styles.logo}>
        <rect x="1" y="1" width="30" height="30" rx="9" fill="var(--accent)" />
        <path d="M8 24V17h5v7M13.5 24V10h5v14M19 24v-9.5h5V24" fill="var(--on-accent)" />
        <path d="M6 24.5h20" stroke="var(--on-accent)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
);

// Pages put their "⋯" menu (and other page actions) into the top bar with <PageActions>.
const SlotContext = createContext(null);

export const PageActions = ({ children }) => {
    const slot = useContext(SlotContext);
    return slot ? createPortal(children, slot) : null;
};

// New pages start at the top; back/forward (POP) keeps the browser's scroll restoration.
// Only the path counts, so switching tabs via search params keeps the position.
const ScrollToTop = () => {
    const { pathname } = useLocation();
    const navigationType = useNavigationType();

    const typeRef = useRef(navigationType);
    useEffect(() => {
        typeRef.current = navigationType;
    });

    useEffect(() => {
        if (typeRef.current !== 'POP') {
            window.scrollTo(0, 0);
        }
    }, [pathname]);

    return null;
};

const SIDEBAR_LIVE = 4;
const TAB_ROOTS = ['/', '/players', '/manage', '/account'];
// Leaderboards, games and tournaments all live under the club tab.
const OTHER_TABS = ['/players', '/manage', '/account', '/vs', '/combined'];

const Sidebar = () => {
    const { t } = useI18n();
    const { canEdit, isAdmin } = useAuth();
    const { club, leaderboards, openNew } = useActions();
    const live = (club.data?.tournaments || []).slice(0, SIDEBAR_LIVE);
    const moreLive = (club.data?.tournaments?.length || 0) - live.length;
    const link = ({ isActive }) => `${styles.navItem} ${isActive ? styles.navActive : ''}`;

    return (
        <aside className={styles.sidebar} aria-label={t('common.mainNav')}>
            <NavLink to="/" className={styles.sideBrand}>
                <Logo size={32} />
                <span className="ellipsis">{t('appName')}</span>
            </NavLink>

            <nav className={styles.navGroup}>
                <NavLink to="/" end className={link} data-tour="club">
                    <Icon name="trophy" />
                    {t('nav.club')}
                </NavLink>
                <NavLink to="/players" className={link} data-tour="players">
                    <Icon name="users" />
                    {t('nav.players')}
                </NavLink>
                <NavLink to="/vs" className={link}>
                    <Icon name="swords" />
                    {t('nav.compare')}
                </NavLink>
                {leaderboards.length > 1 && (
                    <NavLink to="/combined" className={link}>
                        <Icon name="layers" />
                        {t('place.combinedTitle')}
                    </NavLink>
                )}
            </nav>

            {live.length > 0 && (
                <div className={styles.navGroup}>
                    <span className={styles.navHeading}>{t('place.live')}</span>
                    {live.map((tournament) => (
                        <NavLink
                            key={tournament.id}
                            to={`/tournaments/${tournament.id}`}
                            className={link}
                        >
                            <span
                                className={
                                    tournament.status === 'live' ? styles.liveDot : styles.draftDot
                                }
                                aria-hidden="true"
                            />
                            <span className="ellipsis">{tournament.name}</span>
                        </NavLink>
                    ))}
                    {moreLive > 0 && (
                        <NavLink to="/?live=all" className={styles.navItem}>
                            <span className={styles.navMore}>
                                {t('home.moreLive', { n: moreLive })}
                            </span>
                        </NavLink>
                    )}
                </div>
            )}

            {leaderboards.length > 0 && (
                <div className={styles.navGroup}>
                    <span className={styles.navHeading}>{t('place.leaderboards')}</span>
                    {leaderboards
                        .filter((entry) => entry.active)
                        .map((entry) => {
                            return (
                                <NavLink key={entry.id} to={`/${entry.slug}`} className={link}>
                                    <GameMark gameType={entry.gameType} />
                                    <span className="ellipsis">{entry.name}</span>
                                </NavLink>
                            );
                        })}
                </div>
            )}

            {canEdit && (
                <div className={styles.navGroup} data-tour="add">
                    <span className={styles.navHeading}>{t('nav.add')}</span>
                    <button
                        type="button"
                        className={styles.navItem}
                        onClick={() => openNew('tournament')}
                    >
                        <Icon name="swords" />
                        {t('leaderboard.newTournament')}
                    </button>
                    <button
                        type="button"
                        className={styles.navItem}
                        onClick={() => openNew('player')}
                    >
                        <Icon name="userPlus" />
                        {t('player.new')}
                    </button>
                    {isAdmin && (
                        <button
                            type="button"
                            className={styles.navItem}
                            onClick={() => openNew('leaderboard')}
                            data-tour="newLeaderboard"
                        >
                            <Icon name="plus" />
                            {t('place.newLeaderboard')}
                        </button>
                    )}
                </div>
            )}

            <div className={`${styles.navGroup} ${styles.navBottom}`}>
                {isAdmin && (
                    <NavLink to="/manage" className={link} data-tour="manage">
                        <Icon name="sliders" />
                        {t('nav.manage')}
                    </NavLink>
                )}
                <NavLink to="/account" className={link} data-tour="account">
                    <Icon name="user" />
                    {t('nav.account')}
                </NavLink>
            </div>
        </aside>
    );
};

const TabBar = ({ inClub }) => {
    const { t } = useI18n();
    const { canEdit, isAdmin } = useAuth();
    const tab = (to, id, icon, end, label = t(`nav.${id}`), marker = id) => (
        <NavLink
            key={id}
            to={to}
            end={end}
            data-tour={marker}
            className={({ isActive }) =>
                `${styles.tabItem} ${isActive || (id === 'club' && inClub) ? styles.tabActive : ''}`
            }
        >
            <span className={styles.tabIcon}>
                <Icon name={icon} size={22} />
            </span>
            <span>{label}</span>
        </NavLink>
    );

    return (
        <nav className={styles.tabbar} aria-label={t('common.mainNav')}>
            {tab('/', 'club', 'trophy', true)}
            {tab('/players', 'players', 'users')}
            {canEdit &&
                (isAdmin
                    ? tab('/manage', 'manage', 'sliders')
                    : tab('/manage', 'manage', 'userPlus', false, t('nav.add'), 'add'))}
            {tab('/account', 'account', 'user')}
        </nav>
    );
};

export const Layout = () => {
    const { t } = useI18n();
    const { leaderboards } = useActions();
    const location = useLocation();
    const navigate = useNavigate();
    const [slot, setSlot] = useState(null);
    const isRoot = TAB_ROOTS.includes(location.pathname);
    const inClub = !OTHER_TABS.some((prefix) => location.pathname.startsWith(prefix));

    // Only step back inside the app; a page opened from a shared link goes up to the club.
    const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'));

    return (
        <SlotContext.Provider value={slot}>
            <ScrollToTop />
            <div className={styles.shell}>
                <a href="#main" className={styles.skip}>
                    {t('common.skip')}
                </a>
                <Sidebar />
                <div className={styles.column}>
                    <header className={styles.topbar}>
                        <div className={styles.topbarInner}>
                            {!isRoot && (
                                <button
                                    type="button"
                                    className={styles.back}
                                    onClick={goBack}
                                    aria-label={t('common.back')}
                                >
                                    <Icon name="back" size={24} />
                                </button>
                            )}
                            <NavLink to="/" className={styles.brand}>
                                <Logo size={30} />
                                <span>{t('appName')}</span>
                            </NavLink>
                            <span data-tour="leaderboards">
                                <Menu
                                    icon="trophy"
                                    tourTarget="leaderboardMenu"
                                    label={t('place.leaderboards')}
                                    items={[
                                        ...leaderboards
                                            .filter((entry) => entry.active)
                                            .map((entry) => ({
                                                label: `${entry.name}${entry.mode === 'casual' ? ` · ${t('leaderboard.casual')}` : ''}`,
                                                icon: 'trophy',
                                                to: `/${entry.slug}`,
                                            })),
                                        {
                                            label: t('place.combinedTitle'),
                                            icon: 'layers',
                                            to: '/combined',
                                        },
                                    ]}
                                />
                            </span>
                            <div className={styles.slot} ref={setSlot} />
                        </div>
                    </header>
                    <OutboxBanner />

                    <main id="main" className={styles.main}>
                        <Suspense fallback={<Spinner />}>
                            <Outlet />
                        </Suspense>
                    </main>
                </div>
                <TabBar inClub={inClub} />
                {/* On Account (where people log in) only hints for what they just did. */}
                <TourLauncher
                    startPage={isRoot && location.pathname !== '/account'}
                    hintsOnly={location.pathname === '/account'}
                />
            </div>
        </SlotContext.Provider>
    );
};

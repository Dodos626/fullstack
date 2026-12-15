import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import styles from './Layout.module.css';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { Icon } from './Icon';
import { OutboxBanner } from './OutboxBanner';

const TAB_ICONS = { club: 'trophy', players: 'users', manage: 'sliders', account: 'user' };

export const Logo = ({ size = 32 }) => (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className={styles.logo}>
        <rect x="1" y="1" width="30" height="30" rx="9" fill="var(--accent)" />
        <path d="M8 24V17h5v7M13.5 24V10h5v14M19 24v-9.5h5V24" fill="var(--on-accent)" />
        <path d="M6 24.5h20" stroke="var(--on-accent)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
);

export const Layout = () => {
    const { t } = useI18n();
    const { canEdit } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const isRoot = location.pathname === '/';
    const tabs = [
        { to: '/', id: 'club', end: true },
        { to: '/players', id: 'players' },
        ...(canEdit ? [{ to: '/manage', id: 'manage' }] : []),
        { to: '/account', id: 'account' },
    ];
    // Leaderboards, games and tournaments all live under the club tab.
    const inClub =
        !['/players', '/manage', '/account', '/vs'].some((prefix) =>
            location.pathname.startsWith(prefix)
        ) || location.pathname === '/';

    return (
        <div className={styles.shell}>
            <a href="#main" className={styles.skip}>
                {t('common.skip')}
            </a>
            <header className={styles.topbar}>
                <div className={styles.topbarInner}>
                    {!isRoot && (
                        <button
                            type="button"
                            className={styles.back}
                            onClick={() =>
                                window.history.length > 1 ? navigate(-1) : navigate('/')
                            }
                            aria-label={t('common.back')}
                        >
                            <Icon name="back" size={24} />
                        </button>
                    )}
                    <NavLink to="/" className={styles.brand}>
                        <Logo size={30} />
                        <span>{t('appName')}</span>
                    </NavLink>
                </div>
            </header>
            <OutboxBanner />

            <main id="main" className={styles.main}>
                <Outlet />
            </main>

            <nav className={styles.tabbar} aria-label={t('common.mainNav')}>
                {tabs.map((tab) => (
                    <NavLink
                        key={tab.id}
                        to={tab.to}
                        end={tab.end}
                        className={({ isActive }) =>
                            `${styles.tabItem} ${isActive || (tab.id === 'club' && inClub) ? styles.tabActive : ''}`
                        }
                    >
                        <span className={styles.tabIcon}>
                            <Icon name={TAB_ICONS[tab.id]} size={22} />
                        </span>
                        <span>{t(`nav.${tab.id}`)}</span>
                    </NavLink>
                ))}
            </nav>
        </div>
    );
};

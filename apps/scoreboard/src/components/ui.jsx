import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './ui.module.css';
import { useI18n } from '../i18n/I18nContext';
import { manaColor } from '../games/presentation';
import { Icon } from './Icon';

const cx = (...names) => names.filter(Boolean).join(' ');

export const Button = ({ variant, size, block, className, type = 'button', ...props }) => (
    <button
        type={type}
        className={cx(
            styles.button,
            variant && styles[variant],
            size === 'small' && styles.small,
            block && styles.block,
            className
        )}
        {...props}
    />
);

export const ButtonLink = ({ variant, size, block, className, ...props }) => (
    <Link
        className={cx(
            styles.button,
            variant && styles[variant],
            size === 'small' && styles.small,
            block && styles.block,
            className
        )}
        {...props}
    />
);

export const IconButton = ({ label, className, ...props }) => (
    <button
        type="button"
        aria-label={label}
        title={label}
        className={cx(styles.iconButton, className)}
        {...props}
    />
);

export const Card = ({ to, className, children, ...props }) =>
    to ? (
        <Link to={to} className={cx(styles.card, styles.cardLink, className)} {...props}>
            {children}
        </Link>
    ) : (
        <div className={cx(styles.card, className)} {...props}>
            {children}
        </div>
    );

export const Chip = ({ active, as: Component = 'button', className, ...props }) => (
    <Component
        type={Component === 'button' ? 'button' : undefined}
        className={cx(
            styles.chip,
            active && styles.chipActive,
            Component !== 'button' && styles.chipStatic,
            className
        )}
        {...props}
    />
);

export const ChipRow = ({ children }) => <div className={styles.chipRow}>{children}</div>;

export const Badge = ({ live, children }) => (
    <span className={cx(styles.badge, live && styles.badgeLive)}>{children}</span>
);

export const Section = ({ title, action, children }) => (
    <section className={styles.section}>
        {(title || action) && (
            <div className={styles.sectionHeader}>
                {title && <h2>{title}</h2>}
                {action}
            </div>
        )}
        {children}
    </section>
);

export const Field = ({ label, hint, children }) => (
    <label className={styles.field}>
        <span className={styles.label}>{label}</span>
        {children}
        {hint && <span className={styles.hint}>{hint}</span>}
    </label>
);

export const Input = ({ className, ...props }) => (
    <input className={cx(styles.input, className)} {...props} />
);

export const Select = ({ className, children, ...props }) => (
    <select className={cx(styles.input, className)} {...props}>
        {children}
    </select>
);

export const Textarea = ({ className, ...props }) => (
    <textarea className={cx(styles.input, className)} {...props} />
);

export const ErrorBox = ({ error, onRetry }) => {
    const { t } = useI18n();

    if (!error) {
        return null;
    }

    return (
        <div className={styles.error} role="alert">
            <div className="spread">
                <span>{error.message || String(error) || t('common.error')}</span>
                {onRetry && (
                    <Button size="small" onClick={onRetry}>
                        {t('common.retry')}
                    </Button>
                )}
            </div>
        </div>
    );
};

export const Empty = ({ children, icon = 'dice', action }) => {
    const { t } = useI18n();
    return (
        <div className={styles.empty}>
            <span className={styles.emptyIcon}>
                <Icon name={icon} size={26} />
            </span>
            <span>{children || t('common.none')}</span>
            {action}
        </div>
    );
};

export const Spinner = () => {
    const { t } = useI18n();
    return (
        <div className={styles.spinner} role="status">
            <span className="visually-hidden">{t('common.loading')}</span>
        </div>
    );
};

// Renders loading/error states for a useApi result before the page content.
export const Loadable = ({ state, children }) => {
    if (state.loading && !state.data) {
        return <Spinner />;
    }

    if (state.error && !state.data) {
        return <ErrorBox error={state.error} onRetry={state.reload} />;
    }

    return state.data ? children(state.data) : null;
};

export const Tabs = ({ tabs, value, onChange }) => (
    <div className={styles.tabs} role="tablist">
        {tabs.map((tab) => (
            <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={tab.id === value}
                className={cx(styles.tab, tab.id === value && styles.tabActive)}
                onClick={() => onChange(tab.id)}
            >
                {tab.label}
            </button>
        ))}
    </div>
);

export const Segmented = ({ options, value, onChange, label }) => (
    <div className={styles.segmented} role="radiogroup" aria-label={label}>
        {options.map((option) => (
            <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={option.value === value}
                className={cx(styles.segment, option.value === value && styles.segmentActive)}
                onClick={() => onChange(option.value)}
            >
                {option.label}
            </button>
        ))}
    </div>
);

// Mid-tone colours that keep white initials readable (4.5:1) on every theme.
const AVATAR_COLORS = ['#3d6b55', '#9a3f3f', '#7a5a22', '#355a80', '#5e4c86', '#256660', '#86502e'];

export const Avatar = ({ player, size }) => {
    const name = player?.displayName || player?.username || '?';
    const initials = name
        .split(/\s+/)
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
    const hash = [...(player?.username || name)].reduce((sum, char) => sum + char.charCodeAt(0), 0);

    return (
        <span
            className={cx(styles.avatar, size === 'large' && styles.avatarLg)}
            style={{ background: AVATAR_COLORS[hash % AVATAR_COLORS.length] }}
            aria-hidden="true"
        >
            {initials}
        </span>
    );
};

export const Form = ({ results = [] }) => {
    const { t } = useI18n();

    return (
        <span
            className={styles.form}
            aria-label={results.map((code) => t(`result.${code}`)).join(' ')}
        >
            {results.map((code, index) => (
                <span key={index} className={cx(styles.formPip, styles[`pip${code}`])}>
                    {t(`result.${code}`)}
                </span>
            ))}
        </span>
    );
};

export const Mana = ({ colors = [] }) => (
    <span className="row" style={{ gap: 3 }}>
        {colors.map((code) => (
            <span
                key={code}
                className={styles.mana}
                style={{ background: manaColor(code) }}
                title={code}
            />
        ))}
    </span>
);

const ConfirmContext = createContext(async () => false);

// confirm({ title, body, confirmLabel, cancelLabel, danger }) resolves to true or false.
// An in-app replacement for window.confirm that matches the theme and works with touch.
export const ConfirmProvider = ({ children }) => {
    const { t } = useI18n();
    const [request, setRequest] = useState(null);

    const confirm = useCallback(
        (options) =>
            new Promise((resolve) => {
                setRequest({ ...options, resolve });
            }),
        []
    );

    const answer = (value) => {
        request?.resolve(value);
        setRequest(null);
    };

    useEffect(() => {
        if (!request) {
            return undefined;
        }
        const onKey = (event) => {
            if (event.key === 'Escape') {
                request.resolve(false);
                setRequest(null);
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [request]);

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            {request && (
                <div className={styles.confirmBackdrop} onClick={() => answer(false)}>
                    <div
                        className={styles.confirmBox}
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="confirm-title"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <strong id="confirm-title">{request.title}</strong>
                        {request.body && <span className="small muted">{request.body}</span>}
                        <div className={styles.confirmActions}>
                            <Button onClick={() => answer(false)} autoFocus>
                                {request.cancelLabel || t('common.cancel')}
                            </Button>
                            <Button
                                variant={request.danger ? 'danger' : 'primary'}
                                onClick={() => answer(true)}
                            >
                                {request.confirmLabel || t('common.confirm')}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </ConfirmContext.Provider>
    );
};

export const useConfirm = () => useContext(ConfirmContext);

// "More actions" menu. Items: { label, icon, onClick, to, danger, hidden, disabled }.
export const Menu = ({ items, label }) => {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const root = useRef(null);
    const shown = items.filter((item) => item && !item.hidden);

    useEffect(() => {
        if (!open) {
            return undefined;
        }
        const onDown = (event) => {
            if (!root.current?.contains(event.target)) {
                setOpen(false);
            }
        };
        const onKey = (event) => event.key === 'Escape' && setOpen(false);
        document.addEventListener('pointerdown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    if (!shown.length) {
        return null;
    }

    return (
        <div className={styles.menu} ref={root}>
            <IconButton
                label={label || t('nav.more')}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
            >
                <Icon name="more" size={22} />
            </IconButton>
            {open && (
                <div className={styles.menuList} role="menu">
                    {shown.map((item) => {
                        const content = (
                            <>
                                {item.icon && <Icon name={item.icon} size={18} />}
                                <span>{item.label}</span>
                            </>
                        );
                        const className = cx(styles.menuItem, item.danger && styles.menuDanger);
                        return item.to ? (
                            <Link
                                key={item.label}
                                role="menuitem"
                                to={item.to}
                                className={className}
                                onClick={() => setOpen(false)}
                            >
                                {content}
                            </Link>
                        ) : (
                            <button
                                key={item.label}
                                type="button"
                                role="menuitem"
                                className={className}
                                disabled={item.disabled}
                                onClick={() => {
                                    setOpen(false);
                                    item.onClick();
                                }}
                            >
                                {content}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

const ToastContext = createContext(() => {});

// toast('Saved') or toast('Saved', { actions: [{ label, icon, onClick }], duration }).
export const ToastProvider = ({ children }) => {
    const [toast, setToast] = useState(null);
    const timer = useRef(null);

    const show = useCallback((text, { actions = [], duration } = {}) => {
        clearTimeout(timer.current);
        setToast({ text, actions, key: Date.now() });
        timer.current = setTimeout(
            () => setToast(null),
            duration ?? (actions.length ? 7000 : 2400)
        );
    }, []);

    useEffect(() => () => clearTimeout(timer.current), []);

    return (
        <ToastContext.Provider value={show}>
            {children}
            {toast && (
                <div key={toast.key} className={styles.toast} role="status">
                    <Icon name="check" size={18} />
                    <span className={styles.toastText}>{toast.text}</span>
                    {toast.actions.map((action) => (
                        <button
                            key={action.label}
                            type="button"
                            className={styles.toastAction}
                            onClick={() => {
                                clearTimeout(timer.current);
                                setToast(null);
                                action.onClick();
                            }}
                        >
                            {action.icon && <Icon name={action.icon} size={16} />}
                            {action.label}
                        </button>
                    ))}
                </div>
            )}
        </ToastContext.Provider>
    );
};

export const useToast = () => useContext(ToastContext);

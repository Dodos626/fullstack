import {
    Children,
    Fragment,
    cloneElement,
    createContext,
    isValidElement,
    useCallback,
    useContext,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
} from 'react';
import { Link } from 'react-router-dom';
import styles from './ui.module.css';
import { useI18n } from '../i18n/I18nContext';
import { AVATAR_COLORS, manaSymbol } from '../games/presentation';
import { Icon } from './Icon';
import { useFocusTrap } from '../hooks/useFocusTrap';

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

export const ChipRow = ({ children, tour }) => (
    <div className={styles.chipRow} data-tour={tour}>
        {children}
    </div>
);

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

const CONTROLS = ['input', 'select', 'textarea', Input, Select, Textarea];

// Gives the first text control (Input, Select, Textarea, possibly inside a fragment) the
// label's id and the hint. Returns the new children and the control's id (if any).
const linkControl = (children, extra) => {
    let controlId;
    const visit = (nodes) =>
        Children.map(nodes, (child) => {
            if (controlId || !isValidElement(child)) {
                return child;
            }
            if (CONTROLS.includes(child.type)) {
                controlId = child.props.id || extra.id;
                return cloneElement(child, {
                    id: controlId,
                    'aria-describedby': child.props['aria-describedby'] || extra.describedBy,
                });
            }
            if (child.type === Fragment) {
                return cloneElement(child, {}, visit(child.props.children));
            }
            return child;
        });
    const linked = visit(children);
    return { linked, controlId };
};

// A labelled form row. Text controls are linked to the label, so tapping it focuses them;
// anything else (Segmented, chips) becomes a labelled group whose label and hint are plain
// text, so tapping them never activates the first button inside.
export const Field = ({ label, hint, children }) => {
    const baseId = useId();
    const labelId = `${baseId}-label`;
    const hintId = hint ? `${baseId}-hint` : undefined;
    const { linked, controlId } = linkControl(children, {
        id: `${baseId}-control`,
        describedBy: hintId,
    });
    const hintNode = hint && (
        <span id={hintId} className={styles.hint}>
            {hint}
        </span>
    );

    if (controlId) {
        return (
            <div className={styles.field}>
                <label className={styles.label} htmlFor={controlId}>
                    {label}
                </label>
                {linked}
                {hintNode}
            </div>
        );
    }

    return (
        <div
            className={styles.field}
            role="group"
            aria-labelledby={labelId}
            aria-describedby={hintId}
        >
            <span id={labelId} className={styles.label}>
                {label}
            </span>
            {children}
            {hintNode}
        </div>
    );
};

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

// Arrow keys (and Home/End) move between tabs; only the selected tab is in the Tab order.
export const Tabs = ({ tabs, value, onChange, tour }) => {
    const onKeyDown = (event) => {
        const buttons = [...event.currentTarget.querySelectorAll('[role="tab"]')];
        const focused = buttons.indexOf(document.activeElement);
        const index = focused >= 0 ? focused : tabs.findIndex((tab) => tab.id === value);
        const moves = {
            ArrowRight: index + 1,
            ArrowLeft: index - 1,
            Home: 0,
            End: tabs.length - 1,
        };
        if (!(event.key in moves) || !tabs.length) {
            return;
        }
        event.preventDefault();
        const next = (moves[event.key] + tabs.length) % tabs.length;
        onChange(tabs[next].id);
        buttons[next]?.focus();
    };
    return (
        <div className={styles.tabs} role="tablist" data-tour={tour} onKeyDown={onKeyDown}>
            {tabs.map((tab) => (
                <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={tab.id === value}
                    tabIndex={tab.id === value ? 0 : -1}
                    className={cx(styles.tab, tab.id === value && styles.tabActive)}
                    onClick={() => onChange(tab.id)}
                >
                    {tab.label}
                </button>
            ))}
        </div>
    );
};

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

export const ManaSymbol = ({ code, size = 16 }) => (
    <img
        src={manaSymbol(code)}
        alt={code}
        title={code}
        width={size}
        height={size}
        className={styles.mana}
        draggable="false"
    />
);

export const Mana = ({ colors = [], size }) => (
    <span className="row" style={{ gap: 3 }}>
        {colors.map((code) => (
            <ManaSymbol key={code} code={code} size={size} />
        ))}
    </span>
);

const ConfirmContext = createContext(async () => false);

// confirm({ title, body, confirmLabel, cancelLabel, danger }) resolves to true or false.
// An in-app replacement for window.confirm that matches the theme and works with touch.
export const ConfirmProvider = ({ children }) => {
    const { t } = useI18n();
    const [request, setRequest] = useState(null);
    const box = useRef(null);
    const titleId = useId();
    useFocusTrap(box, Boolean(request));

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
        // Capture phase on window runs before any sheet's Escape handler underneath.
        const onKey = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopImmediatePropagation();
                request.resolve(false);
                setRequest(null);
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [request]);

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            {request && (
                <div className={styles.confirmBackdrop} onClick={() => answer(false)}>
                    <div
                        ref={box}
                        className={styles.confirmBox}
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby={titleId}
                        tabIndex={-1}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <strong id={titleId}>{request.title}</strong>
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
export const Menu = ({ items, label, icon = 'more', tourTarget = 'pageMenu' }) => {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const root = useRef(null);
    const list = useRef(null);
    const shown = items.filter((item) => item && !item.hidden);
    const menuItems = () => [
        ...(list.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || []),
    ];
    // Closing from the keyboard or an item puts focus back on the menu button.
    const close = () => {
        setOpen(false);
        root.current?.querySelector('[aria-haspopup="menu"]')?.focus();
    };

    useEffect(() => {
        if (!open) {
            return undefined;
        }
        menuItems()[0]?.focus();
        const onDown = (event) => {
            if (!root.current?.contains(event.target)) {
                setOpen(false);
            }
        };
        const onKey = (event) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                close();
            }
        };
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
                data-tour={tourTarget}
                label={label || t('nav.more')}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
            >
                <Icon name={icon} size={22} />
            </IconButton>
            {open && (
                <div
                    ref={list}
                    className={styles.menuList}
                    role="menu"
                    onKeyDown={(event) => {
                        const entries = menuItems();
                        const index = entries.indexOf(document.activeElement);
                        const moves = {
                            ArrowDown: index + 1,
                            ArrowUp: index - 1,
                            Home: 0,
                            End: entries.length - 1,
                        };
                        if (event.key === 'Tab') {
                            setOpen(false);
                        } else if (event.key in moves && entries.length) {
                            event.preventDefault();
                            entries[(moves[event.key] + entries.length) % entries.length].focus();
                        }
                    }}
                >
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
                                    close();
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

const WarningIcon = () => (
    <svg
        viewBox="0 0 24 24"
        width={18}
        height={18}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
    >
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
    </svg>
);

const ToastContext = createContext(null);

// toast('Saved') or toast('Saved', { actions: [{ label, icon, onClick }], duration, tone }).
// tone 'error' shows a warning icon in the danger colour; toast.error(errorOrText) is the
// shorthand for failures and accepts an Error.
export const ToastProvider = ({ children }) => {
    const { t } = useI18n();
    const [toast, setToast] = useState(null);

    const value = useMemo(() => {
        const show = (text, { actions = [], duration, tone = 'success' } = {}) =>
            setToast((previous) => ({
                text,
                actions,
                tone,
                duration,
                key: (previous?.key ?? 0) + 1,
            }));
        const error = (reason, options) =>
            show((typeof reason === 'string' ? reason : reason?.message) || t('common.error'), {
                ...options,
                tone: 'error',
            });
        return Object.assign(show, { error });
    }, [t]);

    useEffect(() => {
        if (!toast) {
            return undefined;
        }
        const timer = setTimeout(
            () => setToast(null),
            toast.duration ?? (toast.actions.length ? 7000 : toast.tone === 'error' ? 4000 : 2400)
        );
        return () => clearTimeout(timer);
    }, [toast]);

    const isError = toast?.tone === 'error';

    return (
        <ToastContext.Provider value={value}>
            {children}
            {toast && (
                <div
                    key={toast.key}
                    className={cx(styles.toast, isError && styles.toastError)}
                    role={isError ? 'alert' : 'status'}
                >
                    {isError ? <WarningIcon /> : <Icon name="check" size={18} />}
                    <span className={styles.toastText}>{toast.text}</span>
                    {toast.actions.map((action) => (
                        <button
                            key={action.label}
                            type="button"
                            className={styles.toastAction}
                            data-tour={action.tour}
                            onClick={() => {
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

const noopToast = Object.assign(() => {}, { error: () => {} });

export const useToast = () => useContext(ToastContext) || noopToast;

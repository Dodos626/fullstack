import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './Sheet.module.css';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from './Icon';
import { useFocusTrap } from '../hooks/useFocusTrap';

// Bottom sheet on phones, centered dialog on wider screens.
// `confirmClose` (a message) asks before closing by backdrop, Escape or the close button,
// so half-entered results are not lost by an accidental tap.
export const Sheet = ({ open, title, onClose, children, footer, confirmClose }) => {
    const { t } = useI18n();
    const panel = useRef(null);
    const titleId = useId();
    const [asking, setAsking] = useState(false);
    const requestClose = () => (confirmClose ? setAsking(true) : onClose());
    // Escape dismisses the inner discard prompt first; otherwise it asks to close.
    const onEscape = () => (asking ? setAsking(false) : requestClose());
    const closeRef = useRef(onEscape);
    useEffect(() => {
        closeRef.current = onEscape;
    });

    useFocusTrap(panel, open);

    useEffect(() => {
        if (!open) {
            return undefined;
        }

        const onKey = (event) => {
            if (event.key === 'Escape') {
                closeRef.current();
            }
        };
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';

        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = '';
        };
    }, [open]);

    if (!open) {
        return null;
    }

    return createPortal(
        <div className={styles.backdrop} onClick={requestClose}>
            <div
                ref={panel}
                className={styles.panel}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                onClick={(event) => event.stopPropagation()}
            >
                <div className={styles.handle} aria-hidden="true" />
                <header className={styles.header}>
                    <h2 id={titleId}>{title}</h2>
                    <button
                        type="button"
                        className={styles.close}
                        onClick={requestClose}
                        aria-label={t('common.close')}
                    >
                        <Icon name="x" size={20} />
                    </button>
                </header>
                <div className={styles.body}>{children}</div>
                {footer && <footer className={styles.footer}>{footer}</footer>}
                {asking && (
                    <div
                        className={styles.confirm}
                        role="alertdialog"
                        aria-labelledby={`${titleId}-confirm`}
                    >
                        <strong id={`${titleId}-confirm`}>{confirmClose.title}</strong>
                        <span className="small muted">{confirmClose.body}</span>
                        <div className={styles.confirmActions}>
                            <button
                                type="button"
                                className={styles.confirmKeep}
                                onClick={() => setAsking(false)}
                                autoFocus
                            >
                                {confirmClose.keep}
                            </button>
                            <button
                                type="button"
                                className={styles.confirmDiscard}
                                onClick={() => {
                                    setAsking(false);
                                    onClose();
                                }}
                            >
                                {confirmClose.discard}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
};

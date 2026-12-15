import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import styles from './Sheet.module.css';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from './Icon';

// Bottom sheet on phones, centered dialog on wider screens.
export const Sheet = ({ open, title, onClose, children, footer }) => {
    const { t } = useI18n();
    const panel = useRef(null);

    useEffect(() => {
        if (!open) {
            return undefined;
        }

        const previous = document.activeElement;
        const onKey = (event) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        panel.current?.focus();

        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = '';
            previous?.focus?.();
        };
    }, [open, onClose]);

    if (!open) {
        return null;
    }

    return createPortal(
        <div className={styles.backdrop} onClick={onClose}>
            <div
                ref={panel}
                className={styles.panel}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                tabIndex={-1}
                onClick={(event) => event.stopPropagation()}
            >
                <div className={styles.handle} aria-hidden="true" />
                <header className={styles.header}>
                    <h2>{title}</h2>
                    <button
                        type="button"
                        className={styles.close}
                        onClick={onClose}
                        aria-label={t('common.close')}
                    >
                        <Icon name="x" size={20} />
                    </button>
                </header>
                <div className={styles.body}>{children}</div>
                {footer && <footer className={styles.footer}>{footer}</footer>}
            </div>
        </div>,
        document.body
    );
};

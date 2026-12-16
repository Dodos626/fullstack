import { useEffect, useState, useSyncExternalStore } from 'react';
import styles from './OutboxBanner.module.css';
import {
    clearOutboxFailures,
    flushOutbox,
    getOutbox,
    getOutboxFailures,
    subscribeOutbox,
    subscribeOutboxFailures,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useToast } from './ui';
import { Icon } from './Icon';

const subscribeOnline = (listener) => {
    window.addEventListener('online', listener);
    window.addEventListener('offline', listener);
    return () => {
        window.removeEventListener('online', listener);
        window.removeEventListener('offline', listener);
    };
};

// Shows how many offline game saves are waiting and retries them once signed in.
export const OutboxBanner = () => {
    const { t } = useI18n();
    const { loading, isLoggedIn } = useAuth();
    const toast = useToast();
    const outbox = useSyncExternalStore(subscribeOutbox, getOutbox);
    const failures = useSyncExternalStore(subscribeOutboxFailures, getOutboxFailures);
    const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!loading && isLoggedIn && getOutbox().length) {
            flushOutbox();
        }
    }, [loading, isLoggedIn]);

    const failedBanner = failures.length > 0 && (
        <div className={`${styles.banner} ${styles.failed}`} role="alert">
            <Icon name="x" size={18} />
            <span className="grow">{t('pwa.failed', { n: failures.length })}</span>
            <button type="button" className={styles.dismiss} onClick={clearOutboxFailures}>
                {t('pwa.dismiss')}
            </button>
        </div>
    );

    if (!outbox.length) {
        return failedBanner ? <div className={styles.wrap}>{failedBanner}</div> : null;
    }

    const retry = async () => {
        setBusy(true);
        try {
            const { sent, remaining } = await flushOutbox();
            if (sent && !remaining) {
                toast(t('pwa.synced'));
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={styles.wrap}>
            {failedBanner}
            <div className={styles.banner} role="status">
                <Icon name={online ? 'upload' : 'wifiOff'} size={18} />
                <span className="grow">
                    {t('pwa.waiting', { n: outbox.length })}
                    {!online && ` · ${t('pwa.offline')}`}
                </span>
                <button type="button" className={styles.retry} onClick={retry} disabled={busy}>
                    {busy ? t('pwa.syncing') : t('pwa.retry')}
                </button>
            </div>
        </div>
    );
};

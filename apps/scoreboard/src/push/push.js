import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { isIos, isPhone, isStandalone } from '../tour/install';

// Phone notifications for live tournaments: one on/off switch per device.
//
// state: 'unsupported' (no Push API), 'needsInstall' (iPhone outside the home-screen app),
// 'off' (server has no keys), 'denied' (blocked in the browser), 'on' or 'available'.

const supported = () =>
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

const keyBytes = (base64) => {
    const padded = `${base64}${'='.repeat((4 - (base64.length % 4)) % 4)}`
        .replace(/-/g, '+')
        .replace(/_/g, '/');
    return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
};

// The app's service worker, or null when it isn't registered (development builds, or
// registration failed): without it there are no notifications.
const registration = async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return null;
    return reg.active ? reg : navigator.serviceWorker.ready;
};

export const pushState = async () => {
    if (!supported())
        return isIos() && isPhone() && !isStandalone() ? 'needsInstall' : 'unsupported';
    const config = await api.get('/scoreboard/push').catch(() => null);
    if (!config?.enabled) return 'off';
    const reg = await registration();
    if (!reg) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    const subscription = await reg.pushManager.getSubscription();
    return subscription ? 'on' : 'available';
};

export const enablePush = async (language) => {
    const config = await api.get('/scoreboard/push');
    if (!config.enabled) throw new Error('Notifications are not available');
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return 'denied';
    const reg = await registration();
    if (!reg) throw new Error('Notifications are not available');
    let subscription = await reg.pushManager.getSubscription();
    // A subscription made with an older key can't receive anything; replace it.
    const current = subscription?.options?.applicationServerKey;
    if (
        subscription &&
        current &&
        btoa(String.fromCharCode(...new Uint8Array(current))) !==
            btoa(String.fromCharCode(...keyBytes(config.publicKey)))
    ) {
        await subscription.unsubscribe();
        subscription = null;
    }
    if (!subscription) {
        subscription = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: keyBytes(config.publicKey),
        });
    }
    await api.post('/scoreboard/push/subscriptions', { ...subscription.toJSON(), language });
    return 'on';
};

export const disablePush = async () => {
    const subscription = await (await registration())?.pushManager.getSubscription();
    if (subscription) {
        await api
            .delete('/scoreboard/push/subscriptions', { endpoint: subscription.endpoint })
            .catch(() => {});
        await subscription.unsubscribe();
    }
    return 'available';
};

// Language changes are passed on so notifications arrive in the language the app uses.
export const syncPushLanguage = async (language) => {
    if (!supported() || Notification.permission !== 'granted') return;
    const subscription = await (
        await registration()
    ).pushManager
        .getSubscription()
        .catch(() => null);
    if (subscription) {
        await api
            .post('/scoreboard/push/subscriptions', { ...subscription.toJSON(), language })
            .catch(() => {});
    }
};

export const usePush = (language) => {
    const [state, setState] = useState('loading');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        let alive = true;
        pushState()
            .then((next) => alive && setState(next))
            .catch(() => alive && setState('unsupported'));
        return () => {
            alive = false;
        };
    }, []);
    const toggle = useCallback(async () => {
        setBusy(true);
        try {
            setState(await (state === 'on' ? disablePush() : enablePush(language)));
        } finally {
            setBusy(false);
        }
    }, [state, language]);
    return { state, busy, toggle };
};

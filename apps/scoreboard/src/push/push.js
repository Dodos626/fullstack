import { useCallback, useEffect, useState } from 'react';
import { api, rawRequest } from '../api/client';
import { isIos, isPhone, isStandalone } from '../tour/install';

// Phone notifications for live tournaments: one on/off switch per device.
//
// state: 'unsupported' (no Push API), 'needsInstall' (iPhone outside the home-screen app),
// 'off' (server has no keys), 'denied' (blocked in the browser), 'on' or 'available'.
//
// Errors carry an i18n key in `code` (e.g. 'push.unavailable') for the caller to translate.

export class PushError extends Error {
    constructor(code) {
        super(code);
        this.code = code;
    }
}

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

// Fetched by pushState before the user taps "Turn on", so the tap can ask for permission
// straight away (browsers only allow that at the start of a user gesture).
let publicKey = null;

// The app's service worker, or null when it isn't registered (development builds, or
// registration failed): without it there are no notifications.
const registration = async () => {
    const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
    if (!reg) return null;
    return reg.active ? reg : navigator.serviceWorker.ready;
};

const currentSubscription = async () => {
    const reg = await registration();
    return reg ? reg.pushManager.getSubscription().catch(() => null) : null;
};

// Not api.post/delete: the device's subscription isn't data any screen shows, so it must
// not reload every open screen.
const saveSubscription = (subscription, language) =>
    rawRequest('/scoreboard/push/subscriptions', {
        method: 'POST',
        body: { ...subscription.toJSON(), language },
    });

export const pushState = async () => {
    if (!supported())
        return isIos() && isPhone() && !isStandalone() ? 'needsInstall' : 'unsupported';
    const config = await api.get('/scoreboard/push').catch(() => null);
    publicKey = config?.enabled ? config.publicKey : null;
    if (!publicKey) return 'off';
    const reg = await registration();
    if (!reg) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    const subscription = await reg.pushManager.getSubscription().catch(() => null);
    return subscription ? 'on' : 'available';
};

// Must be called directly from the tap handler: the permission prompt starts before any await.
export const enablePush = (language) => {
    if (!supported() || !publicKey) {
        return Promise.reject(new PushError('push.unavailable'));
    }
    const key = publicKey;
    const asked = Notification.requestPermission();
    return (async () => {
        if ((await asked) !== 'granted') return 'denied';
        const reg = await registration();
        if (!reg) throw new PushError('push.unavailable');
        let subscription = await reg.pushManager.getSubscription().catch(() => null);
        // A subscription made with an older key can't receive anything; replace it.
        const current = subscription?.options?.applicationServerKey;
        if (
            subscription &&
            current &&
            btoa(String.fromCharCode(...new Uint8Array(current))) !==
                btoa(String.fromCharCode(...keyBytes(key)))
        ) {
            await subscription.unsubscribe().catch(() => {});
            subscription = null;
        }
        if (!subscription) {
            subscription = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: keyBytes(key),
            });
        }
        await saveSubscription(subscription, language);
        return 'on';
    })();
};

export const disablePush = async () => {
    const subscription = await currentSubscription();
    if (subscription) {
        await rawRequest('/scoreboard/push/subscriptions', {
            method: 'DELETE',
            body: { endpoint: subscription.endpoint },
        }).catch(() => {});
        await subscription.unsubscribe().catch(() => {});
    }
    return 'available';
};

// Language changes are passed on so notifications arrive in the language the app uses.
export const syncPushLanguage = async (language) => {
    if (!supported() || Notification.permission !== 'granted') return;
    const subscription = await currentSubscription().catch(() => null);
    if (subscription) {
        await saveSubscription(subscription, language).catch(() => {});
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
        const pending = state === 'on' ? disablePush() : enablePush(language);
        setBusy(true);
        try {
            setState(await pending);
        } finally {
            setBusy(false);
        }
    }, [state, language]);
    return { state, busy, toggle };
};

// Translates a push error for a toast.
export const pushErrorText = (error, t) => (error?.code ? t(error.code) : error);

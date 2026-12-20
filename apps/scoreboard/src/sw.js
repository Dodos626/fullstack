// Service worker, built by vite-plugin-pwa (injectManifest). The build injects the list of
// app files with content hashes into self.__WB_MANIFEST, so every release precaches the new
// app shell and drops files that changed; no version number to bump by hand.
import {
    cleanupOutdatedCaches,
    createHandlerBoundToURL,
    precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

self.skipWaiting();

// Also drops the caches of the old hand-written worker (scoreboard-shell-0.0.10 etc.).
const OLD_CACHE = /^scoreboard-(shell|assets|api)-/;
self.addEventListener('activate', (event) =>
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys.filter((key) => OLD_CACHE.test(key)).map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    )
);

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Every route is the same SPA shell. API paths are never navigations to the app.
registerRoute(
    new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//] })
);

// Visitor reads of the scoreboard API, network-first so the last loaded pages work offline.
// The API may live on another origin in development (VITE_API_URL). Anything sent with a
// member's token, the member's own data (/me, /auth) and card search pass through.
const isPublicApiRead = ({ url, request }) =>
    url.pathname.startsWith('/api/scoreboard/') &&
    !request.headers.has('Authorization') &&
    !/^\/api\/scoreboard\/(me|auth|cards)(\/|$)/.test(url.pathname);

registerRoute(
    isPublicApiRead,
    new NetworkFirst({
        cacheName: 'scoreboard-api',
        networkTimeoutSeconds: 4,
        plugins: [new ExpirationPlugin({ maxEntries: 150, maxAgeSeconds: 7 * 24 * 60 * 60 })],
    })
);

// Tournament notifications (new pairing, round clock, results to confirm).
self.addEventListener('push', (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch {
        data = { body: event.data?.text() };
    }
    event.waitUntil(
        self.registration.showNotification(data.title || 'Scoreboard', {
            body: data.body || '',
            tag: data.tag,
            renotify: Boolean(data.tag),
            icon: '/icons/icon-192.png',
            badge: '/icons/badge-96.png',
            data: { url: data.url || '/' },
        })
    );
});

// Only same-origin app paths are opened; anything else falls back to the home page.
const safeTarget = (raw) => {
    try {
        const url = new URL(raw || '/', self.location.origin);
        return url.origin === self.location.origin ? url.pathname + url.search + url.hash : '/';
    } catch {
        return '/';
    }
};

// Tapping a notification shows the tournament in an open app window (the app handles the
// 'navigate' message in main.jsx), or opens a new one.
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = safeTarget(event.notification.data?.url);
    event.waitUntil(
        self.clients.matchAll({ type: 'window' }).then((windows) => {
            const open = windows.find((client) => client.url.startsWith(self.location.origin));
            if (open) {
                open.postMessage({ type: 'navigate', url });
                return open.focus();
            }
            return self.clients.openWindow(url);
        })
    );
});

// The browser rotated the push subscription. The worker can't authenticate to the API, so it
// only resubscribes with the same key; the app re-saves the subscription on its next start
// (and right away if a window is open, on 'push-resubscribed').
self.addEventListener('pushsubscriptionchange', (event) => {
    const options = event.oldSubscription?.options;
    if (!options?.applicationServerKey) return;
    event.waitUntil(
        self.registration.pushManager
            .subscribe(options)
            .then(() => self.clients.matchAll({ type: 'window' }))
            .then((windows) =>
                windows.forEach((client) => client.postMessage({ type: 'push-resubscribed' }))
            )
            .catch(() => {})
    );
});

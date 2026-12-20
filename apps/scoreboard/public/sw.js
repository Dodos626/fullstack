// Hand-written service worker: app shell offline, hashed assets cache-first,
// public scoreboard API reads network-first so the last loaded pages work offline.
// Matches the app version (src/tour/releases.js); a new value clears old caches.
const VERSION = '0.0.10';
const SHELL_CACHE = `scoreboard-shell-${VERSION}`;
const ASSET_CACHE = `scoreboard-assets-${VERSION}`;
const API_CACHE = `scoreboard-api-${VERSION}`;
const CACHES = [SHELL_CACHE, ASSET_CACHE, API_CACHE];
const SHELL = ['/', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(SHELL_CACHE)
            .then((cache) => cache.addAll(SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key.startsWith('scoreboard-') && !CACHES.includes(key))
                        .map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

const isApiRead = (url) => url.pathname.startsWith('/api/scoreboard/');

const networkFirst = async (request, cacheName, fallbackUrl) => {
    const cache = await caches.open(cacheName);
    try {
        const response = await fetch(request);
        if (response.ok) {
            cache.put(fallbackUrl || request, response.clone());
        }
        return response;
    } catch (error) {
        const cached = await cache.match(fallbackUrl || request);
        if (cached) {
            return cached;
        }
        throw error;
    }
};

const cacheFirst = async (request) => {
    const cache = await caches.open(ASSET_CACHE);
    const cached = await cache.match(request);
    if (cached) {
        return cached;
    }
    const response = await fetch(request);
    if (response.ok) {
        cache.put(request, response.clone());
    }
    return response;
};

self.addEventListener('fetch', (event) => {
    const { request } = event;

    if (request.method !== 'GET') {
        return;
    }

    const url = new URL(request.url);

    if (request.mode === 'navigate') {
        // Every route is the same SPA shell; keep the latest copy under '/'.
        event.respondWith(networkFirst(request, SHELL_CACHE, '/'));
        return;
    }

    if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
        event.respondWith(cacheFirst(request));
        return;
    }

    // The API may live on another origin in development (VITE_API_URL). Only visitor
    // reads are cached; anything sent with a member's token (and /me) passes through.
    if (
        isApiRead(url) &&
        url.pathname !== '/api/scoreboard/me' &&
        !request.headers.has('Authorization')
    ) {
        event.respondWith(networkFirst(request, API_CACHE));
    }
});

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
            badge: '/icons/icon-192.png',
            data: { url: data.url || '/' },
        })
    );
});

// Tapping a notification opens (or focuses) the tournament.
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
            const open = windows.find((client) => client.url.startsWith(self.location.origin));
            if (open) {
                return open.focus().then((client) => client.navigate?.(target) ?? client);
            }
            return self.clients.openWindow(target);
        })
    );
});

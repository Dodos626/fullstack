import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/alegreya/700.css';
import '@fontsource/alegreya/800.css';
import '@fontsource/alegreya-sc/700.css';
import '@fontsource/alegreya-sc/800.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import { App } from './App';
import './styles/global.css';

// After a release, an open tab may ask for a code chunk that no longer exists: reload once
// to pick up the new build (at most once a minute, so a broken deploy can't loop).
window.addEventListener('vite:preloadError', (event) => {
    const key = 'scoreboard.preloadReload';
    const last = Number(sessionStorage.getItem(key)) || 0;
    if (Date.now() - last < 60000) return;
    event.preventDefault();
    sessionStorage.setItem(key, String(Date.now()));
    window.location.reload();
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    // Notification taps in an open window (see src/sw.js).
    navigator.serviceWorker.addEventListener('message', (event) => {
        const { type, url } = event.data || {};
        if (type !== 'navigate' || typeof url !== 'string' || !url.startsWith('/')) return;
        if (url !== window.location.pathname + window.location.search + window.location.hash) {
            window.location.assign(url);
        }
    });
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
}

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <App />
    </StrictMode>
);

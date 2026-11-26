import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './index.css';
import './theme.css';
import App from './App.jsx';

// Pages restored from the back/forward cache can come back with React's scheduler
// stuck, so routing updates the URL but never re-renders. Start fresh instead.
window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
        window.location.reload();
    }
});

const rootElement = document.getElementById('root');
const application = (
    <StrictMode>
        <App />
    </StrictMode>
);

if (rootElement.hasChildNodes()) {
    hydrateRoot(rootElement, application);
} else {
    createRoot(rootElement).render(application);
}

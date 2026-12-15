import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

// Keep in sync with the inline script in index.html, which applies the
// stored choice before React loads to avoid a flash of the default theme.
export const THEMES = [
    { id: 'map', swatch: ['#101827', '#1c293b', '#c9a45c'], meta: '#101827' },
    { id: 'felt', swatch: ['#0d211b', '#153229', '#d9ae52'], meta: '#0d211b' },
    { id: 'parchment', swatch: ['#efe6d2', '#fffcf4', '#8b6420'], meta: '#efe6d2' },
];
export const BACKGROUNDS = ['map', 'hex', 'cards', 'plain'];

const STORAGE_KEY = 'scoreboard.appearance';
const DEFAULTS = { theme: 'map', background: 'map' };

const read = () => {
    try {
        const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}');
        return {
            theme: THEMES.some((entry) => entry.id === stored.theme)
                ? stored.theme
                : DEFAULTS.theme,
            background: BACKGROUNDS.includes(stored.background)
                ? stored.background
                : DEFAULTS.background,
        };
    } catch {
        return DEFAULTS;
    }
};

const ThemeContext = createContext(null);

export const ThemeProvider = ({ children }) => {
    const [appearance, setAppearance] = useState(read);

    useEffect(() => {
        const root = document.documentElement;
        root.dataset.theme = appearance.theme;
        root.dataset.bg = appearance.background;
        const meta = document.querySelector('meta[name="theme-color"]');
        meta?.setAttribute(
            'content',
            THEMES.find((entry) => entry.id === appearance.theme)?.meta || '#101827'
        );
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
        } catch {
            // Storage can be unavailable in private modes.
        }
    }, [appearance]);

    const setTheme = useCallback((theme) => setAppearance((prev) => ({ ...prev, theme })), []);
    const setBackground = useCallback(
        (background) => setAppearance((prev) => ({ ...prev, background })),
        []
    );

    const value = useMemo(
        () => ({ ...appearance, setTheme, setBackground }),
        [appearance, setTheme, setBackground]
    );

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => useContext(ThemeContext);

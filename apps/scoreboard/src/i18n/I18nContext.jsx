import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { messages } from './messages';

const I18nContext = createContext(null);
const LANGUAGES = ['en', 'el'];

const initialLanguage = () => {
    try {
        const stored = window.localStorage.getItem('scoreboardLanguage');
        if (LANGUAGES.includes(stored)) {
            return stored;
        }
    } catch {
        // Storage can be unavailable in private modes.
    }

    return navigator.language?.toLowerCase().startsWith('el') ? 'el' : 'en';
};

const lookup = (dictionary, key) =>
    key.split('.').reduce((value, part) => (value == null ? undefined : value[part]), dictionary);

// Plural messages are { one, other } objects, picked by params.n.
export const translate = (language, key, params) => {
    let template = lookup(messages[language], key) ?? lookup(messages.en, key) ?? key;

    if (template?.other !== undefined && params?.n !== undefined) {
        template = Number(params.n) === 1 ? template.one : template.other;
    }
    if (typeof template !== 'string' || !params) {
        return template;
    }

    return template.replace(/\{(\w+)\}/g, (match, name) =>
        params[name] === undefined ? match : String(params[name])
    );
};

export const I18nProvider = ({ children }) => {
    const [language, setLanguageState] = useState(initialLanguage);

    useEffect(() => {
        document.documentElement.lang = language;
    }, [language]);

    const setLanguage = useCallback((next) => {
        setLanguageState(next);
        try {
            window.localStorage.setItem('scoreboardLanguage', next);
        } catch {
            // Ignore storage failures.
        }
    }, []);

    const t = useCallback((key, params) => translate(language, key, params), [language]);

    // Picks the current language from a { en, el } label object or returns plain strings.
    const label = useCallback(
        (value) => {
            if (!value || typeof value === 'string') {
                return value || '';
            }
            return value[language] || value.en || '';
        },
        [language]
    );

    const formatDate = useCallback(
        (value, options = { day: 'numeric', month: 'short', year: 'numeric' }) =>
            value
                ? new Intl.DateTimeFormat(language === 'el' ? 'el-GR' : 'en-GB', options).format(
                      new Date(value)
                  )
                : '',
        [language]
    );

    const relative = useCallback(
        (value) => {
            if (!value) {
                return '';
            }

            const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60000);

            if (minutes < 1) {
                return t('time.justNow');
            }
            if (minutes < 60) {
                return t('time.minutesAgo', { n: minutes });
            }
            if (minutes < 60 * 24) {
                return t('time.hoursAgo', { n: Math.round(minutes / 60) });
            }
            if (minutes < 60 * 24 * 30) {
                return t('time.daysAgo', { n: Math.round(minutes / 1440) });
            }
            return formatDate(value);
        },
        [t, formatDate]
    );

    const value = useMemo(
        () => ({ language, languages: LANGUAGES, setLanguage, t, label, formatDate, relative }),
        [language, setLanguage, t, label, formatDate, relative]
    );

    return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useI18n = () => useContext(I18nContext);

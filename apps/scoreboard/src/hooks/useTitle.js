import { useEffect } from 'react';
import { useI18n } from '../i18n/I18nContext';

// Sets the document title to "<text> · <app name>" while the page is shown.
// Falsy text (e.g. data still loading) shows just the app name.
export const useTitle = (text) => {
    const { t } = useI18n();
    const appName = t('appName');

    useEffect(() => {
        const previous = document.title;
        document.title = text ? `${text} · ${appName}` : appName;
        return () => {
            document.title = previous;
        };
    }, [text, appName]);
};

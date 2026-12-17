import { useI18n } from '../../i18n/I18nContext';

export const nameOf = (player) => player.displayName || player.username;

// "1st", "2nd"… or "1η", "2η"…
export const useOrdinal = () => {
    const { language } = useI18n();
    return (n) =>
        language === 'el'
            ? `${n}η`
            : `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
};

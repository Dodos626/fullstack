import { useI18n } from '../i18n/I18nContext';

// "Bo3 · G1 Theo · G2 Eleni · G3 Theo" for a best-of match, or nothing.
export const MatchLine = ({ game, className }) => {
    const { t } = useI18n();
    const games = game.meta?.games;

    if (!Array.isArray(games) || !games.length) {
        return null;
    }

    const byId = new Map(game.participants.map((entry) => [entry.playerId, entry.player]));
    const sides = game.meta.sides || game.participants.map((entry) => entry.playerId);
    const who = (winner) => {
        if (winner === 'draw') {
            return t('game.draw');
        }
        const player = byId.get(sides[winner === 'a' ? 0 : 1]);
        return player?.firstName || player?.displayName || '?';
    };

    return (
        <span className={className}>
            {game.meta.bestOf ? `Bo${game.meta.bestOf} · ` : ''}
            {games
                .map((winner, index) => t('match.gameShort', { n: index + 1, who: who(winner) }))
                .join(' · ')}
        </span>
    );
};

import { createContext, useContext, useMemo } from 'react';
import { useApi } from '../hooks/useApi';

// Game definitions come from the backend registry so new games only need backend code,
// plus optional frontend presentation in ./presentation.js.
const GamesContext = createContext(null);

const fieldsForFormat = (fields = [], format) =>
    fields.filter((field) => !field.formats || field.formats.includes(format));

export const GamesProvider = ({ children }) => {
    const { data, loading, error, reload } = useApi('/scoreboard/meta');

    const value = useMemo(() => {
        const games = data?.games || [];
        const byId = new Map(games.map((game) => [game.id, game]));
        const getGame = (id) => byId.get(id) || null;
        const getFormat = (gameType, format) =>
            getGame(gameType)?.formats.find((entry) => entry.id === format) || null;

        return {
            loading,
            error,
            reload,
            games,
            shapes: data?.shapes || [],
            getGame,
            getFormat,
            gameFields: (leaderboard) =>
                fieldsForFormat(getGame(leaderboard?.gameType)?.gameFields, leaderboard?.format),
            participantFields: (leaderboard) =>
                fieldsForFormat(
                    getGame(leaderboard?.gameType)?.participantFields,
                    leaderboard?.format
                ),
            allFields: (leaderboard) => {
                const game = getGame(leaderboard?.gameType);
                return [...(game?.gameFields || []), ...(game?.participantFields || [])];
            },
        };
    }, [data, loading, error, reload]);

    return <GamesContext.Provider value={value}>{children}</GamesContext.Provider>;
};

export const useGames = () => useContext(GamesContext);

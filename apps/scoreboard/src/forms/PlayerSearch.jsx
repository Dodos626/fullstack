import { useEffect, useState } from 'react';
import { Chip, Input } from '../components/ui';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from '../components/Icon';

// Site-wide player search used to add players who are not registered at the current place.
export const PlayerSearch = ({ exclude, onPick }) => {
    const { t } = useI18n();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState({ term: '', players: [] });
    const term = query.trim();

    useEffect(() => {
        if (term.length < 2) {
            return undefined;
        }
        let cancelled = false;
        const timer = setTimeout(() => {
            api.get('/scoreboard/players', { q: term })
                .then((players) => !cancelled && setResults({ term, players }))
                .catch(() => !cancelled && setResults({ term, players: [] }));
        }, 250);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [term]);

    const visible =
        term.length >= 2 && results.term === term
            ? results.players.filter((player) => !exclude?.has(player.id))
            : [];

    return (
        <div className="stack" style={{ gap: 8 }}>
            <Input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('common.searchPlayers')}
                aria-label={t('common.searchPlayers')}
                autoCapitalize="none"
            />
            {visible.length > 0 && (
                <div className="row-wrap">
                    {visible.map((player) => (
                        <Chip
                            key={player.id}
                            onClick={() => {
                                onPick(player);
                                setQuery('');
                            }}
                        >
                            <Icon name="plus" size={16} />
                            {player.displayName} <span className="muted">@{player.username}</span>
                        </Chip>
                    ))}
                </div>
            )}
        </div>
    );
};

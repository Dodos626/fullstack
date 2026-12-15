import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './pages.module.css';
import dstyles from '../components/domain.module.css';
import { Avatar, Empty, Fab, Input, Loadable } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { PlayerForm } from '../forms/PlayerForm';
import { Icon } from '../components/Icon';

export const Players = () => {
    const { t } = useI18n();
    const { canEdit } = useAuth();
    const [query, setQuery] = useState('');
    const [debounced, setDebounced] = useState('');
    const [creating, setCreating] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setDebounced(query.trim()), 250);
        return () => clearTimeout(timer);
    }, [query]);

    const state = useApi('/scoreboard/players', { q: debounced || undefined });

    return (
        <div className="stack-lg">
            <header className={styles.hero}>
                <h1>{t('nav.players')}</h1>
            </header>
            <Input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('common.searchPlayers')}
                aria-label={t('common.searchPlayers')}
                enterKeyHint="search"
            />
            <Loadable state={state}>
                {(players) =>
                    players.length === 0 ? (
                        <Empty />
                    ) : (
                        <div className={dstyles.list}>
                            {players.map((player) => (
                                <Link
                                    key={player.id}
                                    to={`/players/${player.username}`}
                                    className={dstyles.listItem}
                                >
                                    <Avatar player={player} />
                                    <span className="grow">
                                        <strong className="ellipsis" style={{ display: 'block' }}>
                                            {player.displayName}
                                        </strong>
                                        <span className="small muted">
                                            @{player.username}
                                            {player.hasAccount ? ` · ${t('player.hasLogin')}` : ''}
                                        </span>
                                    </span>
                                    <span className={dstyles.chevron}>
                                        <Icon name="next" />
                                    </span>
                                </Link>
                            ))}
                        </div>
                    )
                }
            </Loadable>
            {canEdit && (
                <>
                    <Fab onClick={() => setCreating(true)}>
                        <Icon name="plus" size={22} />
                        {t('player.new')}
                    </Fab>
                    <PlayerForm
                        open={creating}
                        onClose={() => setCreating(false)}
                        onSaved={state.reload}
                    />
                </>
            )}
        </div>
    );
};

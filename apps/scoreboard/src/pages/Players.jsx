import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './pages.module.css';
import dstyles from '../components/domain.module.css';
import { Avatar, Button, Empty, Input, Loadable, Menu } from '../components/ui';
import { PageActions } from '../components/Layout';
import { useApi } from '../hooks/useApi';
import { useSearchParam } from '../hooks/useSearchParam';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useActions } from '../actions/ActionsContext';
import { Icon } from '../components/Icon';

export const Players = () => {
    const { t } = useI18n();
    const { canEdit } = useAuth();
    const { openNew } = useActions();
    // The search is kept in the URL so going back from a profile restores the list.
    const [term, setTerm] = useSearchParam('q', '');
    const [query, setQuery] = useState(term);

    useEffect(() => {
        const timer = setTimeout(() => setTerm(query.trim()), 250);
        return () => clearTimeout(timer);
    }, [query, setTerm]);

    const state = useApi('/scoreboard/players', { q: term || undefined });

    return (
        <div className="stack-lg">
            {canEdit && (
                <PageActions>
                    <Menu
                        items={[
                            {
                                label: t('player.new'),
                                icon: 'userPlus',
                                onClick: () => openNew('player'),
                            },
                        ]}
                    />
                </PageActions>
            )}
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
                autoCapitalize="none"
            />
            <Loadable state={state}>
                {(players) =>
                    players.length === 0 ? (
                        <Empty
                            icon="search"
                            action={
                                canEdit &&
                                term && (
                                    <Button
                                        variant="primary"
                                        onClick={() => openNew('player', { name: term })}
                                    >
                                        <Icon name="userPlus" />
                                        {t('player.addNamed', { name: term })}
                                    </Button>
                                )
                            }
                        >
                            {term ? t('player.noMatch', { q: term }) : t('place.noPlayers')}
                        </Empty>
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
                <Button variant="ghost" onClick={() => openNew('player')}>
                    <Icon name="userPlus" />
                    {t('player.new')}
                </Button>
            )}
        </div>
    );
};

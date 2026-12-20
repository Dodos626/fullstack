import dstyles from '../components/domain.module.css';
import { Sheet } from '../components/Sheet';
import { Avatar, Button, Section, useToast } from '../components/ui';
import { PlayerSearch } from './PlayerSearch';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from '../components/Icon';

export const EntrantsSheet = ({ open, data, onClose, onChanged }) => {
    const { t } = useI18n();
    const toast = useToast();
    const { tournament, entrants } = data;
    const ids = new Set(entrants.map((entry) => entry.id));

    const change = async (body) => {
        try {
            onChanged(await api.post(`/scoreboard/tournaments/${tournament.id}/entries`, body));
        } catch (error) {
            toast.error(error);
        }
    };

    return (
        <Sheet open={open} title={t('tournament.entrants')} onClose={onClose}>
            <div className="stack-lg">
                <PlayerSearch exclude={ids} onPick={(player) => change({ add: [player.id] })} />
                <Section title={`${t('tournament.entrants')} · ${entrants.length}`}>
                    <div className={dstyles.list}>
                        {entrants.map((entry) => (
                            <div
                                key={entry.id}
                                className={`${dstyles.listItem} ${entry.dropped ? dstyles.dropped : ''}`}
                            >
                                <Avatar player={entry} />
                                <span className="grow ellipsis">
                                    {entry.displayName}
                                    {entry.selfSignup && (
                                        <span className="small muted">
                                            {' '}
                                            · {t('signup.selfTag')}
                                        </span>
                                    )}
                                </span>
                                <Button
                                    size="small"
                                    onClick={() =>
                                        change(
                                            entry.dropped
                                                ? { undrop: [entry.id] }
                                                : { drop: [entry.id] }
                                        )
                                    }
                                >
                                    {entry.dropped ? t('tournament.undrop') : t('tournament.drop')}
                                </Button>
                                <Button
                                    size="small"
                                    variant="ghost"
                                    onClick={() => change({ remove: [entry.id] })}
                                    aria-label={t('common.remove')}
                                >
                                    <Icon name="x" size={18} />
                                </Button>
                            </div>
                        ))}
                    </div>
                </Section>
            </div>
        </Sheet>
    );
};

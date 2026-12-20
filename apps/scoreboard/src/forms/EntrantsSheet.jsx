import { useState } from 'react';
import dstyles from '../components/domain.module.css';
import { Sheet } from '../components/Sheet';
import { Avatar, Button, Field, Section, Segmented, useToast } from '../components/ui';
import { PlayerSearch } from './PlayerSearch';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from '../components/Icon';

export const EntrantsSheet = ({ open, data, onClose, onChanged }) => {
    const { t } = useI18n();
    const toast = useToast();
    const { tournament, entrants, structure } = data;
    const ids = new Set(entrants.map((entry) => entry.id));
    // After round 1, a new player's missed rounds count as byes or losses.
    const late = structure.lateEntry || { late: false, allowed: false };
    const [lateResult, setLateResult] = useState('loss');

    const change = async (body) => {
        try {
            onChanged(await api.post(`/scoreboard/tournaments/${tournament.id}/entries`, body));
        } catch (error) {
            toast.error(error);
        }
    };
    const add = (player) => change({ add: [player.id], ...(late.late ? { lateResult } : {}) });

    return (
        <Sheet open={open} title={t('tournament.entrants')} onClose={onClose}>
            <div className="stack-lg">
                {late.late && !late.allowed ? (
                    <p className="small muted" role="status">
                        {t('late.notAllowed')}
                    </p>
                ) : (
                    <div className="stack">
                        {late.late && (
                            <Field label={t('late.missedRounds')} hint={t('late.hint')}>
                                <Segmented
                                    label={t('late.missedRounds')}
                                    value={lateResult}
                                    onChange={setLateResult}
                                    options={[
                                        { value: 'loss', label: t('late.loss') },
                                        { value: 'bye', label: t('late.bye') },
                                    ]}
                                />
                            </Field>
                        )}
                        <PlayerSearch exclude={ids} onPick={add} />
                    </div>
                )}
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
                                    {entry.late && (
                                        <span className="small muted">
                                            {' '}
                                            ·{' '}
                                            {t('late.tag', {
                                                n: entry.late.from,
                                                result: t(`late.${entry.late.missed}`),
                                            })}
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

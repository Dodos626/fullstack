import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import styles from './pages.module.css';
import cstyles from '../components/Challenges.module.css';
import { Empty, IconButton, Loadable, Section } from '../components/ui';
import { Icon } from '../components/Icon';
import { PageActions } from '../components/Layout';
import { ChallengeProgress, useChallengeScope, useChallengeTiming } from '../components/Challenges';
import { ChallengeForm } from '../forms/ChallengeForm';
import { useApi } from '../hooks/useApi';
import { useTitle } from '../hooks/useTitle';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { useActions } from '../actions/ActionsContext';

export const Challenge = () => {
    const { id } = useParams();
    const { t, formatDate } = useI18n();
    const { isAdmin, me } = useAuth();
    const { leaderboards } = useActions();
    const navigate = useNavigate();
    const state = useApi(`/scoreboard/challenges/${id}`);
    const [editing, setEditing] = useState(false);
    const timing = useChallengeTiming();
    const scope = useChallengeScope();
    useTitle(state.data?.title || t('challenges.title'));

    return (
        <Loadable state={state}>
            {(challenge) => (
                <div className="stack-lg">
                    {isAdmin && (
                        <PageActions>
                            <IconButton
                                label={t('challenges.edit')}
                                onClick={() => setEditing(true)}
                            >
                                <Icon name="edit" />
                            </IconButton>
                        </PageActions>
                    )}
                    <header className={styles.hero}>
                        <h1>{challenge.title}</h1>
                        <p className="muted">
                            {t(`challenges.metric.${challenge.metric}.goal`, {
                                n: challenge.target,
                            })}
                        </p>
                        <div className={cstyles.meta}>
                            <span>
                                <Icon name="calendar" size={16} />
                                {formatDate(challenge.startsAt)} – {formatDate(challenge.endsAt)}
                            </span>
                            <span>
                                <Icon name="hourglass" size={16} />
                                {timing(challenge)}
                            </span>
                            <span>
                                <Icon name="dice" size={16} />
                                {scope(challenge)}
                            </span>
                        </div>
                        {challenge.description && <p>{challenge.description}</p>}
                    </header>

                    <Section
                        title={t('challenges.standings', {
                            done: challenge.progress.filter((row) => row.completed).length,
                            n: challenge.progress.length,
                        })}
                    >
                        {challenge.progress.length === 0 ? (
                            <Empty icon="target">{t('challenges.noProgress')}</Empty>
                        ) : (
                            <ChallengeProgress challenge={challenge} myPlayerId={me?.player?.id} />
                        )}
                    </Section>

                    {isAdmin && (
                        <ChallengeForm
                            open={editing}
                            challenge={challenge}
                            leaderboards={leaderboards}
                            onClose={() => setEditing(false)}
                            onSaved={() => state.reload()}
                            onDeleted={() => navigate('/', { replace: true })}
                        />
                    )}
                </div>
            )}
        </Loadable>
    );
};

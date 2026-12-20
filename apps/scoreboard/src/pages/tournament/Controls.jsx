import styles from '../pages.module.css';
import { Button } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../i18n/I18nContext';
import { nextStep } from '../../games/tournament';

// The main button for each next step of a paired tournament.
const STEPS = {
    pair: { icon: 'swords', label: (step, t) => t('structure.pairRound', { n: step.round }) },
    cut: { icon: 'trophy', label: (step, t) => t('structure.startCut', { n: step.size }) },
    'cut-next': { icon: 'trophy', label: (step, t) => t('structure.nextCutRound') },
    done: { icon: 'check', label: (step, t) => t('tournament.finish'), finishes: true },
};

// The one main action for the tournament's current state, plus the round timer.
// Less common actions (re-pair, end early, reopen) live in the page's "⋯" menu.
export const Controls = ({ data, busy, update, pair, finish }) => {
    const { t } = useI18n();
    const { tournament, structure } = data;
    const auto = structure.structure !== 'manual';

    // Paired events start by pairing round 1 (which also makes them live).
    if (tournament.status === 'draft') {
        return (
            <Button
                variant="primary"
                block
                disabled={busy}
                onClick={auto ? pair : () => update({ status: 'live' })}
                data-tour="tournamentAction"
            >
                <Icon name={auto ? 'swords' : 'next'} />
                {auto ? t('structure.startAndPair') : t('tournament.start')}
            </Button>
        );
    }

    if (tournament.status === 'finished') {
        return null;
    }

    const timer = (
        <div className={styles.controls} data-tour="tournamentTimer">
            {(auto ? [structure.roundMinutes || 50] : [50, 30]).map((minutes) => (
                <Button
                    key={minutes}
                    size="small"
                    disabled={busy}
                    onClick={() => update({ roundMinutes: minutes })}
                >
                    <Icon name="timer" />
                    {t('tournament.setTimer', { n: minutes })}
                </Button>
            ))}
            {tournament.roundEndsAt && (
                <Button size="small" disabled={busy} onClick={() => update({ roundMinutes: 0 })}>
                    {t('tournament.clearTimer')}
                </Button>
            )}
        </div>
    );

    if (auto) {
        const step = nextStep(data);
        const action = STEPS[step.kind];
        return (
            <div className="stack">
                {action && (
                    <Button
                        variant="primary"
                        block
                        disabled={busy}
                        onClick={action.finishes ? () => update({ status: 'finished' }) : pair}
                        data-tour="tournamentAction"
                    >
                        <Icon name={action.icon} />
                        {action.label(step, t)}
                    </Button>
                )}
                {step.kind === 'wait' && (
                    <p className="small muted" style={{ textAlign: 'center' }}>
                        {t('structure.tablesLeft', { n: step.open })}
                    </p>
                )}
                {tournament.status === 'live' && timer}
            </div>
        );
    }

    return (
        <div className="stack">
            <div className={styles.controls}>
                <Button
                    disabled={busy || tournament.currentRound <= 1}
                    onClick={() => update({ currentRound: tournament.currentRound - 1 })}
                >
                    <Icon name="back" />
                    {t('tournament.previousRound')}
                </Button>
                <Button
                    variant="primary"
                    disabled={busy}
                    onClick={() => update({ currentRound: tournament.currentRound + 1 })}
                    data-tour="tournamentNext"
                >
                    {t('tournament.nextRound')}
                    <Icon name="next" />
                </Button>
            </div>
            {timer}
            <Button block disabled={busy} onClick={finish}>
                <Icon name="check" />
                {t('tournament.finish')}
            </Button>
        </div>
    );
};

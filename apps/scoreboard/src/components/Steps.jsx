import styles from './Steps.module.css';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from './Icon';

// Progress for a multi-step sheet: "Step 2 of 4 · Result" with one segment per step.
// Finished steps can be tapped to go back to them; later steps can't be skipped to.
export const StepBar = ({ steps, current, onGo }) => {
    const { t } = useI18n();

    return (
        <nav className={styles.bar} aria-label={t('steps.progress')}>
            <p className={styles.caption} aria-live="polite">
                <span className={styles.count}>
                    {t('steps.count', { n: current + 1, total: steps.length })}
                </span>
                <span className={styles.title}>{steps[current].label}</span>
            </p>
            <ol className={styles.segments}>
                {steps.map((step, index) => {
                    const done = index < current;
                    const active = index === current;
                    return (
                        <li key={step.id}>
                            <button
                                type="button"
                                className={`${styles.segment} ${done ? styles.done : ''} ${active ? styles.active : ''}`}
                                disabled={!done}
                                aria-current={active ? 'step' : undefined}
                                aria-label={`${t('steps.count', { n: index + 1, total: steps.length })} · ${step.label}`}
                                onClick={() => onGo(index)}
                            >
                                <span className={styles.dot} aria-hidden="true">
                                    {done ? (
                                        <Icon name="check" size={12} strokeWidth={3} />
                                    ) : (
                                        index + 1
                                    )}
                                </span>
                                <span className={styles.label}>{step.label}</span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
};

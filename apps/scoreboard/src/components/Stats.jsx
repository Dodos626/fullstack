import styles from './domain.module.css';
import { Empty, Section } from './ui';
import { MetaValue } from './MetaValue';
import { useI18n } from '../i18n/I18nContext';

export const StatTiles = ({ items }) => (
    <div className={styles.statGrid}>
        {items.map((item) => (
            <div key={item.label} className={styles.stat}>
                <span className={styles.statValue}>{item.value}</span>
                <span className={styles.statLabel}>{item.label}</span>
            </div>
        ))}
    </div>
);

// Win-rate bars per field value (commanders, decks, titles…).
export const FieldStats = ({ stats, fields }) => {
    const { t, label } = useI18n();
    const entries = Object.entries(stats || {}).filter(([, values]) => values.length > 0);

    if (entries.length === 0) {
        return <Empty />;
    }

    return (
        <div className="stack-lg">
            {entries.map(([key, values]) => {
                const field = fields.find((entry) => entry.key === key);
                const max = Math.max(...values.map((value) => value.games));

                return (
                    <Section key={key} title={label(field?.label) || key}>
                        <div className={styles.bars}>
                            {values.slice(0, 10).map((value) => (
                                <div key={value.value} className={styles.bar}>
                                    <div className="spread small">
                                        <span className="ellipsis">
                                            <MetaValue
                                                field={field}
                                                value={
                                                    key === 'colors' ? [value.value] : value.value
                                                }
                                            />
                                            {key === 'colors' && ` ${value.value}`}
                                        </span>
                                        <span className="muted tabular">
                                            {value.wins}/{value.games} · {value.winRate}%
                                        </span>
                                    </div>
                                    <div
                                        className={styles.barTrack}
                                        title={`${t('leaderboard.games')}: ${value.games}`}
                                    >
                                        <div
                                            className={`${styles.barFill} ${styles.barWin}`}
                                            style={{
                                                width: `${(value.games / max) * 100}%`,
                                                opacity: 0.35 + (value.winRate / 100) * 0.65,
                                            }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Section>
                );
            })}
        </div>
    );
};

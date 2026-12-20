import styles from './Charts.module.css';
import { useI18n } from '../i18n/I18nContext';

// Lightweight SVG/CSS charts tuned for small screens.

export const Donut = ({ value, total, label, sublabel, color = 'var(--accent)' }) => {
    const ratio = total ? value / total : 0;
    const radius = 42;
    const circumference = 2 * Math.PI * radius;

    return (
        <div className={styles.donut}>
            <svg viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r={radius} className={styles.donutTrack} />
                <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    className={styles.donutValue}
                    style={{
                        stroke: color,
                        strokeDasharray: `${ratio * circumference} ${circumference}`,
                    }}
                />
            </svg>
            <div className={styles.donutCenter}>
                <strong>{label}</strong>
                {sublabel && <span>{sublabel}</span>}
            </div>
        </div>
    );
};

// Split bar: left player share, draws, right player share.
export const SplitBar = ({ left, draws = 0, right, height = 12 }) => {
    const total = left + draws + right || 1;

    return (
        <div className={styles.split} style={{ height }}>
            <span style={{ width: `${(left / total) * 100}%`, background: 'var(--accent)' }} />
            <span style={{ width: `${(draws / total) * 100}%`, background: 'var(--silver)' }} />
            <span style={{ width: `${(right / total) * 100}%`, background: 'var(--danger)' }} />
        </div>
    );
};

export const Columns = ({ data, value, label, format = (entry) => entry, max }) => {
    const top = max ?? Math.max(1, ...data.map(value));

    return (
        <div
            className={styles.columns}
            style={{ gridTemplateColumns: `repeat(${data.length}, 1fr)` }}
        >
            {data.map((entry, index) => {
                const amount = value(entry);
                return (
                    <div key={index} className={styles.column} title={String(format(amount))}>
                        <span className={styles.columnValue}>{amount ? format(amount) : ''}</span>
                        <span className={styles.columnTrack}>
                            <span
                                className={styles.columnFill}
                                style={{ height: `${(amount / top) * 100}%` }}
                            />
                        </span>
                        <span className={styles.columnLabel}>{label(entry)}</span>
                    </div>
                );
            })}
        </div>
    );
};

// Cumulative points line with win/loss dots.
export const Sparkline = ({ points }) => {
    const { t } = useI18n();
    if (points.length < 2) {
        return null;
    }

    const width = 300;
    const height = 90;
    const values = points.map((entry) => entry.points);
    const min = Math.min(0, ...values);
    const max = Math.max(1, ...values);
    const x = (index) => 6 + (index / (points.length - 1)) * (width - 12);
    const y = (amount) => height - 8 - ((amount - min) / (max - min)) * (height - 16);
    const line = points.map((entry, index) => `${x(index)},${y(entry.points)}`).join(' ');

    return (
        <svg
            viewBox={`0 0 ${width} ${height}`}
            className={styles.spark}
            role="img"
            aria-label={t('stats.pointsOverTime')}
        >
            <polyline
                points={`6,${height - 8} ${line} ${width - 6},${height - 8}`}
                className={styles.sparkArea}
            />
            <polyline points={line} className={styles.sparkLine} />
            {points.map((entry, index) => (
                <circle
                    key={index}
                    cx={x(index)}
                    cy={y(entry.points)}
                    r="2.6"
                    fill={
                        entry.result === 'win'
                            ? 'var(--success)'
                            : entry.result === 'draw'
                              ? 'var(--silver)'
                              : 'var(--danger)'
                    }
                />
            ))}
        </svg>
    );
};

export const Meter = ({ label, value, expected, suffix = '%' }) => (
    <div className={styles.meter}>
        <div className="spread small">
            <span>{label}</span>
            <strong className="tabular">
                {value}
                {suffix}
            </strong>
        </div>
        <div className={styles.meterTrack}>
            <span className={styles.meterFill} style={{ width: `${Math.min(100, value)}%` }} />
            {expected !== undefined && (
                <span
                    className={styles.meterExpected}
                    style={{ left: `${Math.min(100, expected)}%` }}
                />
            )}
        </div>
    </div>
);

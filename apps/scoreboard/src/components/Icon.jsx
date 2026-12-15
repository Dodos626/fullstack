// Stroke icons on a 24px grid (paths adapted from Lucide, ISC licence).
// Decorative by default; pass `label` when the icon is the only content.
const PATHS = {
    plus: ['M5 12h14', 'M12 5v14'],
    x: ['M18 6 6 18', 'm6 6 12 12'],
    check: ['M20 6 9 17l-5-5'],
    back: ['m15 18-6-6 6-6'],
    next: ['m9 18 6-6-6-6'],
    arrowRight: ['M5 12h14', 'm12 5 7 7-7 7'],
    pin: [
        'M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0',
        'C:12:10:3',
    ],
    trophy: [
        'M6 9H4.5a2.5 2.5 0 0 1 0-5H6',
        'M18 9h1.5a2.5 2.5 0 0 0 0-5H18',
        'M4 22h16',
        'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22',
        'M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22',
        'M18 2H6v7a6 6 0 0 0 12 0V2Z',
    ],
    crown: [
        'M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.6a1 1 0 0 0 1.52.3l4.27-3.67a.5.5 0 0 1 .8.52l-2.83 10.25a1 1 0 0 1-.96.73H5.81a1 1 0 0 1-.96-.73L2.02 6.02a.5.5 0 0 1 .8-.52l4.27 3.67a1 1 0 0 0 1.52-.3Z',
        'M5 21h14',
    ],
    swords: [
        'M14.5 17.5 3 6V3h3l11.5 11.5',
        'm13 19 6-6',
        'm16 16 4 4',
        'm19 21 2-2',
        'M14.5 6.5 18 3h3v3l-3.5 3.5',
        'm5 14 4 4',
        'm7 17-3 3',
        'm3 19 2 2',
    ],
    skull: [
        'C:9:12:1',
        'C:15:12:1',
        'M8 20v2h8v-2',
        'm12.5 17-.5-1-.5 1h1z',
        'M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20',
    ],
    target: ['C:12:12:10', 'C:12:12:6', 'C:12:12:2'],
    users: [
        'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
        'C:9:7:4',
        'M22 21v-2a4 4 0 0 0-3-3.87',
        'M16 3.13a4 4 0 0 1 0 7.75',
    ],
    user: ['M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2', 'C:12:7:4'],
    sliders: [
        'M21 4h-7',
        'M10 4H3',
        'M21 12h-9',
        'M8 12H3',
        'M21 20h-5',
        'M12 20H3',
        'M14 2v4',
        'M8 10v4',
        'M16 18v4',
    ],
    tv: [
        'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z',
        'M8 21h8',
        'M12 17v4',
    ],
    timer: ['M10 2h4', 'm12 14 3-3', 'C:12:14:8'],
    layers: [
        'M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z',
        'm22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65',
        'm22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65',
    ],
    dice: [
        'M4 10h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z',
        'm17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6',
        'M6 18h.01',
        'M10 14h.01',
        'M15 6h.01',
        'M18 9h.01',
    ],
    cards: [
        'M9 3h9a2 2 0 0 1 2 2v12',
        'M5 7h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z',
        'M9.5 11.5 11 14l-1.5 2.5L8 14Z',
    ],
    meeple: [
        'M12 2.5a2.8 2.8 0 0 0-2.8 2.8c0 .8.3 1.5.8 2C6.3 8 3 9.4 3 11.3c0 1.1 1.4 1.5 3.2 1.2L4.2 19.8a1 1 0 0 0 1 1.2h4.3l2.5-3.8 2.5 3.8h4.3a1 1 0 0 0 1-1.2l-2-7.3c1.8.3 3.2-.1 3.2-1.2 0-1.9-3.3-3.3-7-4 .5-.5.8-1.2.8-2a2.8 2.8 0 0 0-2.8-2.8Z',
    ],
    sparkles: [
        'M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 8.5A2 2 0 0 0 15.5 9.94l6.14 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0Z',
    ],
    flame: [
        'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5Z',
    ],
    palette: [
        'M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-1.8a1.7 1.7 0 0 0-1.2 2.9 1.7 1.7 0 0 1-1.2 3.1Z',
        'C:13.5:6.5:.5',
        'C:17.5:10.5:.5',
        'C:8.5:7.5:.5',
        'C:6.5:12.5:.5',
    ],
    globe: ['C:12:12:10', 'M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20', 'M2 12h20'],
    logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'm16 17 5-5-5-5', 'M21 12H9'],
    edit: [
        'M12 20h9',
        'M16.38 3.62a2.12 2.12 0 1 1 3 3L7.37 18.64a2 2 0 0 1-.86.5l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.86Z',
    ],
    calendar: [
        'M8 2v4',
        'M16 2v4',
        'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
        'M3 10h18',
    ],
    chart: ['M3 3v16a2 2 0 0 0 2 2h16', 'M18 17V9', 'M13 17V5', 'M8 17v-3'],
    search: ['C:11:11:8', 'm21 21-4.3-4.3'],
};

export const Icon = ({ name, size = 20, label, className, strokeWidth = 2, style }) => {
    const parts = PATHS[name] || PATHS.sparkles;

    return (
        <svg
            viewBox="0 0 24 24"
            width={size}
            height={size}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
            style={{ flex: '0 0 auto', ...style }}
            role={label ? 'img' : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : 'true'}
            focusable="false"
        >
            {parts.map((part) =>
                part.startsWith('C:') ? (
                    <circle
                        key={part}
                        cx={part.split(':')[1]}
                        cy={part.split(':')[2]}
                        r={part.split(':')[3]}
                    />
                ) : (
                    <path key={part} d={part} />
                )
            )}
        </svg>
    );
};

// Coin-style rank marker: gold, silver and bronze for the podium.
export const Medal = ({ rank, size = 28 }) => (
    <span
        className="medal"
        data-rank={rank}
        style={{ width: size, height: size, fontSize: size * 0.46 }}
        aria-hidden="true"
    >
        {rank}
    </span>
);

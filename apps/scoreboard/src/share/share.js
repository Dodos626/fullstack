// Canvas helpers for branded share images (no dependencies).
// Colours are fixed (Night map palette) so shared images look the same on every theme.

export const COLORS = {
    bg: '#101827',
    bg2: '#0a111c',
    surface: '#1c293b',
    surface2: '#27374d',
    text: '#e8dfc9',
    muted: '#a9a798',
    gold: '#c9a45c',
    goldText: '#d8b673',
    success: '#8cc4a6',
    danger: '#e59a9a',
    white: '#ffffff',
};

export const FONTS = {
    heading: "'Alegreya', Georgia, serif",
    display: "'Alegreya SC', 'Alegreya', Georgia, serif",
    body: "'IBM Plex Sans', system-ui, 'Segoe UI', Roboto, sans-serif",
};

export const CLUB_NAME = 'Λέσχη Φίλων Φανταστικού';
export const SITE = 'scoreboard.chlktheo.com';

export const font = (weight, size, family = FONTS.body) => `${weight} ${size}px ${family}`;

const FONT_FACES = [
    `700 40px ${FONTS.heading}`,
    `800 40px ${FONTS.heading}`,
    `700 40px ${FONTS.display}`,
    `400 40px ${FONTS.body}`,
    `600 40px ${FONTS.body}`,
    `700 40px ${FONTS.body}`,
];

// Loads Latin and Greek subsets of the page fonts before drawing.
const loadFonts = async () => {
    if (!document.fonts) {
        return;
    }
    try {
        await Promise.all(FONT_FACES.map((spec) => document.fonts.load(spec, 'Aa Λλ ά 0123')));
        await document.fonts.ready;
    } catch {
        // Fall back to whatever fonts are available.
    }
};

export const roundRect = (ctx, x, y, width, height, radius) => {
    ctx.beginPath();
    if (ctx.roundRect) {
        ctx.roundRect(x, y, width, height, radius);
    } else {
        const r = Math.min(radius, width / 2, height / 2);
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + width, y, x + width, y + height, r);
        ctx.arcTo(x + width, y + height, x, y + height, r);
        ctx.arcTo(x, y + height, x, y, r);
        ctx.arcTo(x, y, x + width, y, r);
        ctx.closePath();
    }
};

// Shortens `text` with an ellipsis so it fits `maxWidth` in the current font.
export const ellipsize = (ctx, text, maxWidth) => {
    const value = String(text ?? '');
    if (!maxWidth || ctx.measureText(value).width <= maxWidth) {
        return value;
    }
    const chars = [...value];
    let low = 0;
    let high = chars.length;
    while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (ctx.measureText(`${chars.slice(0, mid).join('').trimEnd()}…`).width <= maxWidth) {
            low = mid;
        } else {
            high = mid - 1;
        }
    }
    return `${chars.slice(0, low).join('').trimEnd()}…`;
};

export const drawText = (
    ctx,
    text,
    x,
    y,
    { font: fontSpec, color = COLORS.text, align = 'left', baseline = 'alphabetic', maxWidth } = {}
) => {
    if (fontSpec) {
        ctx.font = fontSpec;
    }
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    const value = ellipsize(ctx, text, maxWidth);
    ctx.fillText(value, x, y);
    return ctx.measureText(value).width;
};

// Picks the largest font size (down to `min`) at which `text` fits in `maxLines` lines,
// then draws it. Returns the y below the last line.
export const drawFittedText = (
    ctx,
    text,
    x,
    y,
    {
        maxWidth,
        max = 72,
        min = 40,
        weight = 800,
        family = FONTS.heading,
        maxLines = 2,
        lineHeight = 1.1,
        color = COLORS.text,
        align = 'left',
    }
) => {
    const words = String(text ?? '').split(/\s+/);
    let size = max;
    let lines = [];

    for (; size >= min; size -= 2) {
        ctx.font = font(weight, size, family);
        lines = [];
        let line = '';
        for (const word of words) {
            const next = line ? `${line} ${word}` : word;
            if (line && ctx.measureText(next).width > maxWidth) {
                lines.push(line);
                line = word;
            } else {
                line = next;
            }
        }
        lines.push(line);
        if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxWidth)) {
            break;
        }
    }

    size = Math.max(size, min);
    ctx.font = font(weight, size, family);
    if (lines.length > maxLines) {
        lines = [...lines.slice(0, maxLines - 1), lines.slice(maxLines - 1).join(' ')];
    }

    let cursor = y + size;
    for (const line of lines) {
        drawText(ctx, line, x, cursor, { color, align, maxWidth });
        cursor += size * lineHeight;
    }
    return cursor - size * lineHeight + size * 0.35;
};

const MEDALS = {
    1: { light: '#f6dd8a', mid: '#d4af37', dark: '#9c7a1c', ink: '#3a2a05' },
    2: { light: '#f1f4f8', mid: '#b8bfca', dark: '#7c8492', ink: '#23272e' },
    3: { light: '#f0bf95', mid: '#c07f4e', dark: '#7d4a26', ink: '#2e1a0b' },
};

// Coin-style rank marker matching the `.medal` CSS; plain disc beyond third place.
export const drawMedal = (ctx, cx, cy, r, rank) => {
    const medal = MEDALS[rank];
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (medal) {
        const gradient = ctx.createRadialGradient(
            cx - r * 0.3,
            cy - r * 0.4,
            r * 0.1,
            cx,
            cy,
            r * 1.1
        );
        gradient.addColorStop(0, medal.light);
        gradient.addColorStop(0.55, medal.mid);
        gradient.addColorStop(1, medal.dark);
        ctx.fillStyle = gradient;
    } else {
        ctx.fillStyle = COLORS.surface2;
    }
    ctx.fill();
    if (rank === 1) {
        ctx.lineWidth = r * 0.12;
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
        ctx.beginPath();
        ctx.arc(cx, cy, r + ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.stroke();
    }
    drawText(ctx, String(rank ?? '·'), cx, cy + r * 0.04, {
        font: font(800, Math.round(r * (String(rank).length > 1 ? 0.8 : 0.95)), FONTS.body),
        color: medal ? medal.ink : COLORS.text,
        align: 'center',
        baseline: 'middle',
    });
    ctx.restore();
};

const AVATAR_COLORS = ['#3d6b55', '#9a3f3f', '#7a5a22', '#355a80', '#5e4c86', '#256660', '#86502e'];

export const initials = (name) =>
    String(name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => [...part][0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

// Initials circle using the same colour hashing as the Avatar component.
export const drawAvatar = (ctx, cx, cy, r, player) => {
    const name = player?.displayName || player?.username || '?';
    const hash = [...(player?.username || name)].reduce((sum, c) => sum + c.charCodeAt(0), 0);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = AVATAR_COLORS[hash % AVATAR_COLORS.length];
    ctx.fill();
    drawText(ctx, initials(name), cx, cy + r * 0.05, {
        font: font(700, Math.round(r * 0.8), FONTS.body),
        color: COLORS.white,
        align: 'center',
        baseline: 'middle',
    });
    ctx.restore();
};

const MANA = { W: '#f3ead0', U: '#3f7fc1', B: '#4a4140', R: '#d0553f', G: '#3f8a5a', C: '#b9b4ab' };

export const drawManaPips = (ctx, x, cy, colors = [], r = 9) => {
    colors.forEach((code, index) => {
        ctx.beginPath();
        ctx.arc(x + r + index * (r * 2 + 6), cy, r, 0, Math.PI * 2);
        ctx.fillStyle = MANA[code] || MANA.C;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.stroke();
    });
    return colors.length ? colors.length * (r * 2 + 6) - 6 : 0;
};

// The club logo: gold rounded square with a navy bar chart (32px grid).
export const drawLogo = (ctx, x, y, size) => {
    const s = size / 32;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    roundRect(ctx, 1, 1, 30, 30, 9);
    ctx.fillStyle = COLORS.gold;
    ctx.fill();
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(8, 17, 5, 7);
    ctx.fillRect(13.5, 10, 5, 14);
    ctx.fillRect(19, 14.5, 5, 9.5);
    ctx.beginPath();
    ctx.moveTo(6, 24.5);
    ctx.lineTo(26, 24.5);
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = COLORS.bg;
    ctx.stroke();
    ctx.restore();
};

// Map-like contour rings around two off-canvas centres.
const drawContours = (ctx, width, height) => {
    ctx.save();
    ctx.lineWidth = 1.5;
    const centres = [
        { x: width * 0.92, y: height * 0.12, rings: 14, phase: 0.6 },
        { x: width * 0.05, y: height * 0.95, rings: 12, phase: 2.1 },
    ];
    for (const centre of centres) {
        for (let ring = 1; ring <= centre.rings; ring += 1) {
            const base = ring * Math.max(width, height) * 0.045;
            ctx.beginPath();
            for (let step = 0; step <= 120; step += 1) {
                const angle = (step / 120) * Math.PI * 2;
                const wobble =
                    1 +
                    0.08 * Math.sin(angle * 3 + centre.phase + ring * 0.35) +
                    0.04 * Math.sin(angle * 5 - ring * 0.5);
                const px = centre.x + Math.cos(angle) * base * wobble;
                const py = centre.y + Math.sin(angle) * base * wobble;
                if (step === 0) {
                    ctx.moveTo(px, py);
                } else {
                    ctx.lineTo(px, py);
                }
            }
            ctx.strokeStyle = `rgba(201, 164, 92, ${ring % 4 === 0 ? 0.13 : 0.06})`;
            ctx.stroke();
        }
    }
    ctx.restore();
};

/**
 * Creates a branded canvas and calls `draw(ctx, layout)` for the content.
 * layout: { width, height, x, right, top, bottom, contentWidth, centerX }
 */
export const renderCard = async ({ width, height, draw }) => {
    await loadFonts();

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    const gradient = ctx.createLinearGradient(0, 0, width * 0.3, height);
    gradient.addColorStop(0, COLORS.bg);
    gradient.addColorStop(1, COLORS.bg2);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(width / 2, 0, 0, width / 2, 0, width * 0.8);
    glow.addColorStop(0, 'rgba(42, 66, 86, 0.55)');
    glow.addColorStop(1, 'rgba(42, 66, 86, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    drawContours(ctx, width, height);

    roundRect(ctx, 24, 24, width - 48, height - 48, 28);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(201, 164, 92, 0.45)';
    ctx.stroke();

    // Header: logo + club name.
    ctx.font = font(700, 32, FONTS.display);
    const clubWidth = ctx.measureText(CLUB_NAME).width;
    const logoSize = 44;
    const headerX = (width - (logoSize + 16 + clubWidth)) / 2;
    drawLogo(ctx, headerX, 58, logoSize);
    drawText(ctx, CLUB_NAME, headerX + logoSize + 16, 80, {
        color: COLORS.goldText,
        baseline: 'middle',
    });

    drawText(ctx, SITE, width / 2, height - 62, {
        font: font(500, 26, FONTS.body),
        color: COLORS.muted,
        align: 'center',
        baseline: 'middle',
    });

    const layout = {
        width,
        height,
        x: 80,
        right: width - 80,
        top: 140,
        bottom: height - 110,
        contentWidth: width - 160,
        centerX: width / 2,
    };

    await draw(ctx, layout);
    return canvas;
};

const toBlob = (canvas) =>
    new Promise((resolve, reject) =>
        canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error('Image failed'))),
            'image/png'
        )
    );

const download = (blob, fileName) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
};

/**
 * Opens the system share sheet with the PNG when files can be shared, otherwise
 * downloads it. Resolves to 'shared', 'downloaded' or 'cancelled'.
 */
export const shareOrDownload = async (canvas, fileName, text) => {
    const blob = await toBlob(canvas);
    const file = new File([blob], fileName, { type: 'image/png' });

    if (navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({ files: [file], text, title: text });
            return 'shared';
        } catch (error) {
            if (error?.name === 'AbortError') {
                return 'cancelled';
            }
            // NotAllowedError (user activation expired) and others: fall back to a download.
        }
    }

    download(blob, fileName);
    return 'downloaded';
};

export const slugify = (value) =>
    String(value || 'scoreboard')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\u0370-\u03ff]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || 'scoreboard';

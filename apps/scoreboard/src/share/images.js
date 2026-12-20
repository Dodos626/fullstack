import { translate } from '../i18n/I18nContext';
import {
    COLORS,
    FONTS,
    drawAvatar,
    drawFittedText,
    drawManaPips,
    drawMedal,
    drawText,
    font,
    roundRect,
    renderCard,
} from './share';
import { withPrizes } from './prizes';

// Every image function takes an optional last `options` argument:
//   { language: 'en' | 'el', formatLabel: string, subtitle: string }
// `language` defaults to the page language (<html lang>).

const pickLanguage = (options) =>
    options?.language || (document.documentElement.lang === 'el' ? 'el' : 'en');

const translator = (language) => (key, params) => translate(language, key, params);

const formatDate = (value, language) =>
    value
        ? new Intl.DateTimeFormat(language === 'el' ? 'el-GR' : 'en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
          }).format(new Date(value))
        : '';

// Short "what they played" line: commander (+ partner/background), hero, faction or deck.
const PARTICIPANT_KEYS = ['commander', 'partner', 'background', 'hero', 'faction', 'deck'];
const describeParticipant = (meta = {}) =>
    PARTICIPANT_KEYS.map((key) => meta?.[key])
        .filter((value) => value !== undefined && value !== null && value !== '')
        .map((value) => (Array.isArray(value) ? value.join(', ') : String(value)))
        .join(' + ');

const drawPanel = (ctx, x, y, width, height, highlight) => {
    roundRect(ctx, x, y, width, height, 22);
    ctx.fillStyle = highlight ? 'rgba(201, 164, 92, 0.14)' : 'rgba(28, 41, 59, 0.78)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = highlight ? 'rgba(201, 164, 92, 0.6)' : 'rgba(201, 164, 92, 0.2)';
    ctx.stroke();
};

// Text styles shared by the images (spread into drawText options).
const TEXT = {
    boardName: { font: font(600, 30, FONTS.body), color: COLORS.muted, align: 'center' },
    meta: (size) => ({
        font: font(500, size, FONTS.body),
        color: COLORS.goldText,
        align: 'center',
    }),
    columnHeader: { font: font(600, 22, FONTS.body), color: COLORS.muted, align: 'right' },
    label: (size) => ({ font: font(600, size, FONTS.body), color: COLORS.muted }),
    detail: (size) => ({ font: font(500, size, FONTS.body), color: COLORS.muted }),
};

/**
 * Board name, fitted title and a "date · format · …" line, centred. Returns the y below the
 * title (the meta line sits `meta.offset` under it).
 * title: { text, offset, max, min, maxLines? }; meta: { parts, offset, size }
 */
const drawHeader = (ctx, { centerX, contentWidth }, y, { board, title, meta }) => {
    drawText(ctx, board || '', centerX, y + 30, { ...TEXT.boardName, maxWidth: contentWidth });
    const below = drawFittedText(ctx, title.text, centerX, y + title.offset, {
        maxWidth: contentWidth,
        max: title.max,
        min: title.min,
        maxLines: title.maxLines ?? 2,
        align: 'center',
    });
    drawText(ctx, meta.parts.filter(Boolean).join('  ·  '), centerX, below + meta.offset, {
        ...TEXT.meta(meta.size),
        maxWidth: contentWidth,
    });
    return below;
};

const drawDivider = (ctx, x, y, width) => {
    const gradient = ctx.createLinearGradient(x, 0, x + width, 0);
    gradient.addColorStop(0, 'rgba(201, 164, 92, 0)');
    gradient.addColorStop(0.5, 'rgba(201, 164, 92, 0.7)');
    gradient.addColorStop(1, 'rgba(201, 164, 92, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, width, 2);
};

/**
 * Tournament final standings, 1080x1350 (Instagram portrait).
 * tournament: { name, startsAt, kind, status, currentRound }
 * standings: rows from GET /scoreboard/tournaments/:id (rank, player, wins, losses, draws, points)
 * leaderboard: { name, gameType, format }
 * options.prizes: [{ place, prize }] shown under the winners' names
 */
export const tournamentResultImage = (tournament, standings = [], leaderboard = {}, options) => {
    const language = pickLanguage(options);
    const t = translator(language);

    return renderCard({
        width: 1080,
        height: 1350,
        draw: (ctx, layout) => {
            const { x, top, contentWidth, right, bottom } = layout;
            let y = drawHeader(ctx, layout, top + 10, {
                board: leaderboard.name,
                title: { text: tournament.name, offset: 44, max: 76, min: 48 },
                meta: {
                    parts: [
                        formatDate(tournament.startsAt, language),
                        options?.formatLabel,
                        t('share.players', { n: standings.length }),
                    ],
                    offset: 34,
                    size: 30,
                },
            });
            y += 72;
            drawDivider(ctx, x, y, contentWidth);
            y += 26;

            const prizeOf = new Map(
                withPrizes(standings, options?.prizes).map((row) => [row.playerId, row.prize])
            );
            const rows = [...standings]
                .filter((row) => !row.dropped || row.games)
                .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))
                .slice(0, 8);
            const available = bottom - y - 10;
            const gap = 12;
            const rowHeight = Math.min(
                118,
                Math.floor((available - gap * (rows.length - 1)) / Math.max(rows.length, 1))
            );

            // Column headers.
            drawText(ctx, t('share.record'), right - 190, y + 14, TEXT.columnHeader);
            drawText(ctx, t('share.pts'), right - 28, y + 14, TEXT.columnHeader);
            y += 28;

            rows.forEach((row, index) => {
                const rank = row.rank ?? index + 1;
                const podium = rank <= 3;
                const height = podium ? rowHeight : rowHeight - 14;
                drawPanel(ctx, x, y, contentWidth, height, rank === 1);
                const mid = y + height / 2;
                drawMedal(ctx, x + 56, mid, podium ? 32 : 26, rank);
                const name = row.player?.displayName || row.player?.username || '';
                const prize = prizeOf.get(row.playerId);
                drawText(ctx, name, x + 112, prize ? mid - 14 : mid + 2, {
                    font: font(podium ? 700 : 600, podium ? 42 : 36, FONTS.body),
                    color: COLORS.text,
                    baseline: 'middle',
                    maxWidth: contentWidth - 112 - 300,
                });
                if (prize) {
                    drawText(ctx, prize, x + 112, mid + 26, {
                        font: font(500, 26, FONTS.body),
                        color: COLORS.goldText,
                        baseline: 'middle',
                        maxWidth: contentWidth - 112 - 300,
                    });
                }
                drawText(
                    ctx,
                    `${row.wins ?? 0}–${row.losses ?? 0}–${row.draws ?? 0}`,
                    right - 190,
                    mid + 2,
                    {
                        font: font(500, 34, FONTS.body),
                        color: COLORS.muted,
                        align: 'right',
                        baseline: 'middle',
                    }
                );
                drawText(ctx, String(row.points ?? 0), right - 28, mid + 2, {
                    font: font(800, podium ? 46 : 40, FONTS.body),
                    color: rank === 1 ? COLORS.goldText : COLORS.text,
                    align: 'right',
                    baseline: 'middle',
                });
                y += height + gap;
            });
        },
    });
};

const orderParticipants = (game) =>
    [...(game.participants || [])].sort((a, b) => {
        if (game.shape === 'teams') {
            return (a.placement ?? 99) - (b.placement ?? 99) || (a.team ?? 0) - (b.team ?? 0);
        }
        return (a.placement ?? 99) - (b.placement ?? 99);
    });

/**
 * One game's result, 1080x1080.
 * game: GET /scoreboard/games/:id (shape, status, playedAt, meta.title, participants[] with
 *       player, placement, result, score, points, team, meta.{commander,hero,faction,deck,colors})
 * leaderboard: { name } (defaults to game.leaderboard)
 */
export const gameResultImage = (game, leaderboard = game.leaderboard || {}, options) => {
    const language = pickLanguage(options);
    const t = translator(language);

    return renderCard({
        width: 1080,
        height: 1080,
        draw: (ctx, layout) => {
            const { x, top, contentWidth, centerX, right, bottom } = layout;
            let y = drawHeader(ctx, layout, top + 4, {
                board: leaderboard.name,
                title: {
                    text: game.meta?.title || options?.subtitle || t(`shape.${game.shape}`),
                    offset: 42,
                    max: 64,
                    min: 42,
                },
                meta: {
                    parts: [
                        formatDate(game.playedAt, language),
                        game.tournament?.name,
                        game.round ? t('share.round', { n: game.round }) : null,
                    ],
                    offset: 30,
                    size: 28,
                },
            });
            y += 60;

            if (game.shape === 'coop') {
                const result = game.participants?.[0]?.result;
                drawText(
                    ctx,
                    t(`share.coop.${result === 'win' ? 'win' : 'loss'}`),
                    centerX,
                    y + 34,
                    {
                        font: font(800, 40, FONTS.heading),
                        color: result === 'win' ? COLORS.success : COLORS.danger,
                        align: 'center',
                    }
                );
                y += 56;
            }

            drawDivider(ctx, x, y, contentWidth);
            y += 24;

            const rows = orderParticipants(game).slice(0, 8);
            const gap = 12;
            const available = bottom - y;
            const rowHeight = Math.min(
                132,
                Math.floor((available - gap * (rows.length - 1)) / Math.max(rows.length, 1))
            );
            const compact = rowHeight < 100;

            rows.forEach((entry) => {
                const winner = entry.result === 'win';
                drawPanel(ctx, x, y, contentWidth, rowHeight, winner && game.shape !== 'coop');
                const mid = y + rowHeight / 2;
                let textX = x + 28;

                if (game.shape === 'teams') {
                    drawText(ctx, `T${entry.team ?? ''}`, x + 56, mid + 2, {
                        font: font(800, 32, FONTS.body),
                        color: COLORS.goldText,
                        align: 'center',
                        baseline: 'middle',
                    });
                    textX = x + 100;
                } else if (game.shape !== 'coop' && entry.placement) {
                    drawMedal(ctx, x + 56, mid, compact ? 24 : 30, entry.placement);
                    textX = x + 100;
                }

                const avatarR = compact ? 24 : 30;
                drawAvatar(ctx, textX + avatarR, mid, avatarR, entry.player);
                textX += avatarR * 2 + 20;

                const scoreText =
                    entry.score !== null && entry.score !== undefined ? String(entry.score) : '';
                const pointsText = entry.points ? `+${entry.points} ${t('share.pts')}` : '';
                const resultText =
                    game.shape === '1v1' && entry.result ? t(`result.${entry.result}`) : '';
                const nameWidth = right - 28 - textX - 190;
                const detail = describeParticipant(entry.meta);
                const hasDetail = Boolean(detail || entry.meta?.colors?.length);

                drawText(
                    ctx,
                    entry.player?.displayName || '',
                    textX,
                    hasDetail ? mid - 8 : mid + 2,
                    {
                        font: font(winner ? 700 : 600, compact ? 32 : 38, FONTS.body),
                        color: COLORS.text,
                        baseline: hasDetail ? 'alphabetic' : 'middle',
                        maxWidth: nameWidth,
                    }
                );
                if (hasDetail) {
                    const pips = drawManaPips(ctx, textX, mid + 22, entry.meta?.colors || [], 9);
                    drawText(ctx, detail, textX + (pips ? pips + 12 : 0), mid + 32, {
                        ...TEXT.detail(compact ? 22 : 26),
                        maxWidth: nameWidth - (pips ? pips + 12 : 0),
                    });
                }

                const big = scoreText || resultText;
                if (big) {
                    drawText(ctx, big, right - 28, pointsText ? mid - 4 : mid + 2, {
                        font: font(800, compact ? 34 : 42, FONTS.body),
                        color: winner ? COLORS.goldText : COLORS.text,
                        align: 'right',
                        baseline: pointsText ? 'alphabetic' : 'middle',
                    });
                }
                if (pointsText) {
                    drawText(ctx, pointsText, right - 28, big ? mid + 30 : mid + 2, {
                        font: font(600, big ? 24 : 32, FONTS.body),
                        color: COLORS.muted,
                        align: 'right',
                        baseline: big ? 'alphabetic' : 'middle',
                    });
                }
                y += rowHeight + gap;
            });
        },
    });
};

/**
 * A player's year summary, 1080x1350.
 * summary: {
 *   player: { displayName: string, username?: string },
 *   year: number,
 *   title?: string,                       // overrides "My {year} at the club"
 *   totals: { games: number, wins: number, winRate: number },   // winRate 0–100
 *   top?: Array<{ label: string, value: string | number }>,     // up to 5 shown
 *   nemesis?: string | null,             // display name
 *   favouriteOpponent?: string | null,   // display name
 * }
 */
export const summaryImage = (summary, options) => {
    const language = pickLanguage(options);
    const t = translator(language);
    const { player = {}, year, totals = {}, top = [] } = summary;

    return renderCard({
        width: 1080,
        height: 1350,
        draw: (ctx, { x, top: startY, contentWidth, centerX, right }) => {
            let y = startY + 10;
            drawAvatar(ctx, centerX, y + 60, 60, player);
            y += 140;
            y = drawFittedText(ctx, player.displayName || player.username || '', centerX, y, {
                maxWidth: contentWidth,
                max: 72,
                min: 44,
                maxLines: 1,
                align: 'center',
            });
            drawText(ctx, summary.title || t('share.yearTitle', { year }), centerX, y + 30, {
                font: font(700, 36, FONTS.display),
                color: COLORS.goldText,
                align: 'center',
                maxWidth: contentWidth,
            });
            y += 70;
            drawDivider(ctx, x, y, contentWidth);
            y += 30;

            const stats = [
                { label: t('share.games'), value: totals.games ?? 0 },
                { label: t('share.wins'), value: totals.wins ?? 0 },
                { label: t('share.winRate'), value: `${Math.round(totals.winRate ?? 0)}%` },
            ];
            const statGap = 20;
            const statWidth = (contentWidth - statGap * 2) / 3;
            stats.forEach((stat, index) => {
                const sx = x + index * (statWidth + statGap);
                drawPanel(ctx, sx, y, statWidth, 170, index === 1);
                drawText(ctx, String(stat.value), sx + statWidth / 2, y + 98, {
                    font: font(800, 72, FONTS.body),
                    color: index === 1 ? COLORS.goldText : COLORS.text,
                    align: 'center',
                    maxWidth: statWidth - 24,
                });
                drawText(ctx, stat.label, sx + statWidth / 2, y + 140, {
                    ...TEXT.label(26),
                    align: 'center',
                    maxWidth: statWidth - 24,
                });
            });
            y += 200;

            const items = top.slice(0, 5);
            if (items.length) {
                const rowHeight = 72;
                drawPanel(ctx, x, y, contentWidth, items.length * rowHeight + 24);
                items.forEach((item, index) => {
                    const ry = y + 12 + index * rowHeight + rowHeight / 2;
                    drawText(ctx, item.label, x + 32, ry, {
                        ...TEXT.detail(30),
                        baseline: 'middle',
                        maxWidth: contentWidth * 0.45,
                    });
                    drawText(ctx, String(item.value ?? ''), right - 32, ry, {
                        font: font(700, 32, FONTS.body),
                        color: COLORS.text,
                        align: 'right',
                        baseline: 'middle',
                        maxWidth: contentWidth * 0.5 - 40,
                    });
                });
                y += items.length * rowHeight + 24 + 24;
            }

            const rivals = [
                summary.nemesis && { label: t('share.nemesis'), value: summary.nemesis },
                summary.favouriteOpponent && {
                    label: t('share.favourite'),
                    value: summary.favouriteOpponent,
                },
            ].filter(Boolean);
            const rivalWidth = rivals.length === 2 ? (contentWidth - 20) / 2 : contentWidth;
            rivals.forEach((rival, index) => {
                const rx = x + index * (rivalWidth + 20);
                drawPanel(ctx, rx, y, rivalWidth, 130);
                drawText(ctx, rival.label, rx + 28, y + 48, {
                    font: font(600, 26, FONTS.body),
                    color: COLORS.goldText,
                    maxWidth: rivalWidth - 56,
                });
                drawText(ctx, rival.value, rx + 28, y + 98, {
                    font: font(700, 38, FONTS.body),
                    color: COLORS.text,
                    maxWidth: rivalWidth - 56,
                });
            });
        },
    });
};

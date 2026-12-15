import { signed } from '../../shared/pulls/format.js';
import { font } from './canvasFont.js';
import { areaPath, linePath } from './chartPath.js';
import { labelFilter, luckScale } from './chartScale.js';
import { flipDrawer } from './flipMotifs.js';

const WIDTH = 640;
const PAD = 32;
const SCALE = 2;
const MONO = 'Consolas, monospace';
const CONTENT = WIDTH - PAD * 2;
const SCOPE_LINES = 2;
const ICON = 48;
const BADGE_OVERHANG = 5;
const BADGE_HEIGHT = 19;
const BADGE_SIZE = 12;
const CHIP_HEIGHT = ICON + BADGE_OVERHANG;
const CHIP_GAP = 16;
const CHIP_ROWS = 2;
const CHART_HEIGHT = 92;
const STICKER_HEIGHT = 76;
const STICKER_MAX_WIDTH = 130;
const STICKER_CENTER = 64;
const STICKER_GAP = 12;
const STICKER_MIN_TEXT = 160;

function fit(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;

    let cut = text;

    while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);

    return `${cut}…`;
}

function write(ctx, text, x, y, { weight = 700, size = 14, color, align = 'left', maxWidth = Infinity, family }) {
    ctx.font = font(weight, size, family);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(fit(ctx, String(text), maxWidth), x, y);
}

function circle(ctx, x, y, radius) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
}

function wrapLines(ctx, text, maxWidth, maxLines) {
    if (!text) return [];

    ctx.font = font(600, 13);

    const words = text.split(' ');
    const lines = [];
    let line = '';

    for (const word of words) {
        const next = line ? `${line} ${word}` : word;

        if (ctx.measureText(next).width <= maxWidth || !line) {
            line = next;
            continue;
        }

        lines.push(line);
        line = word;
    }

    if (line) lines.push(line);

    if (lines.length <= maxLines) return lines;

    return [...lines.slice(0, maxLines - 1), fit(ctx, lines.slice(maxLines - 1).join(' '), maxWidth)];
}

function layoutChips(lucky) {
    const chips = [];
    const width = ICON + BADGE_OVERHANG;
    let x = PAD;
    let row = 0;

    for (const pull of lucky) {
        if (x + width > WIDTH - PAD) {
            if (row + 1 >= CHIP_ROWS) break;

            row += 1;
            x = PAD;
        }

        chips.push({ ...pull, x, row, width });
        x += width + CHIP_GAP;
    }

    for (let line = 0; line <= row; line++) {
        const inRow = chips.filter((chip) => chip.row === line);
        const end = inRow.at(-1);

        if (!end) continue;

        const shift = (CONTENT - (end.x + end.width - PAD)) / 2;

        for (const chip of inRow) chip.x += shift;
    }

    return { chips, rows: chips.length ? row + 1 : 1 };
}

function drawBadge(ctx, text, right, bottom, colors) {
    ctx.font = font(700, BADGE_SIZE, MONO);

    const width = Math.max(BADGE_HEIGHT, ctx.measureText(text).width + 10);
    const x = right - width;
    const y = bottom - BADGE_HEIGHT;

    ctx.beginPath();
    ctx.roundRect(x, y, width, BADGE_HEIGHT, BADGE_HEIGHT / 2);
    ctx.fillStyle = colors.panel;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = colors.top;
    ctx.stroke();

    write(ctx, text, x + width / 2, y + BADGE_HEIGHT / 2 + 4, {
        size: BADGE_SIZE,
        color: colors.top,
        align: 'center',
        family: MONO,
    });
}

function drawChips(ctx, chips, colors, top) {
    const radius = ICON / 2;

    for (const chip of chips) {
        const cx = chip.x + radius;
        const cy = top + chip.row * (CHIP_HEIGHT + CHIP_GAP) + radius;

        if (chip.image) {
            ctx.save();
            circle(ctx, cx, cy, radius);
            ctx.clip();
            ctx.drawImage(chip.image, cx - radius, cy - radius, ICON, ICON);
            ctx.restore();
        } else {
            circle(ctx, cx, cy, radius);
            ctx.fillStyle = colors.bg;
            ctx.fill();
            write(ctx, chip.name.slice(0, 2), cx, cy + 5, {
                weight: 800,
                size: 14,
                color: colors.text,
                align: 'center',
            });
        }

        circle(ctx, cx, cy, radius);
        ctx.lineWidth = 2;
        ctx.strokeStyle = colors.top;
        ctx.stroke();

        drawBadge(ctx, String(chip.pity), cx + radius + BADGE_OVERHANG, cy + radius + BADGE_OVERHANG, colors);
    }
}

function drawAxis(ctx, chart, colors, bottom) {
    if (chart.start) write(ctx, chart.start, PAD, bottom, { weight: 600, size: 10, color: colors.muted, family: MONO });
    if (chart.end) {
        write(ctx, chart.end, WIDTH - PAD, bottom, {
            weight: 600,
            size: 10,
            color: colors.muted,
            align: 'right',
            family: MONO,
        });
    }
}

function drawMarker(ctx, x, y, text, colors) {
    circle(ctx, x, y, 3.5);
    ctx.fillStyle = colors.accent;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = colors.panel;
    ctx.stroke();

    const align = x < PAD + 30 ? 'left' : x > WIDTH - PAD - 30 ? 'right' : 'center';

    write(ctx, text, x, y - 8, { size: 11, color: colors.accent, align, family: MONO });
}

function drawArea(ctx, points, base, colors) {
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = colors.accent;
    ctx.fill(new Path2D(areaPath(points, base)));
    ctx.globalAlpha = 1;

    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = colors.accent;
    ctx.stroke(new Path2D(linePath(points)));
}

function drawSpark(ctx, chart, colors, top, bottom) {
    const { values } = chart;

    if (values.length < 2) return;

    const plotTop = top + 14;
    const plotBottom = bottom - 14;
    const max = Math.max(1, ...values);
    const step = CONTENT / (values.length - 1);
    const points = values.map((value, index) => [
        PAD + index * step,
        plotBottom - (value / max) * (plotBottom - plotTop),
    ]);
    const peak = values.indexOf(Math.max(...values));

    drawArea(ctx, points, plotBottom, colors);
    drawMarker(ctx, ...points[peak], values[peak].toLocaleString('en'), colors);
    drawAxis(ctx, chart, colors, bottom);
}

function drawHistogram(ctx, { values: buckets }, colors, top, bottom) {
    const plotBottom = bottom - 14;
    const max = Math.max(1, ...buckets.map((bucket) => bucket.count));
    const slot = CONTENT / buckets.length;
    const showLabel = labelFilter(buckets.length, 10);

    buckets.forEach((bucket, index) => {
        const x = PAD + index * slot;
        const height = (bucket.count / max) * (plotBottom - top - 12);

        if (bucket.count) {
            ctx.beginPath();
            ctx.roundRect(x + 2, plotBottom - height, slot - 4, height, 3);
            ctx.fillStyle = colors.accent;
            ctx.globalAlpha = 0.85;
            ctx.fill();
            ctx.globalAlpha = 1;

            write(ctx, bucket.count, x + slot / 2, plotBottom - height - 3, {
                size: 10,
                color: colors.accent,
                align: 'center',
                family: MONO,
            });
        }

        if (showLabel(index)) {
            write(ctx, bucket.from, x + 2, bottom, { weight: 600, size: 10, color: colors.muted, family: MONO });
        }
    });
}

function drawLuck(ctx, chart, colors, top, bottom) {
    const { values } = chart;

    if (values.length < 2) return;

    const plotTop = top + 14;
    const { y } = luckScale(values, plotTop, bottom - 14 - plotTop);
    const step = CONTENT / (values.length - 1);
    const zero = y(0);
    const points = values.map((value, index) => [PAD + index * step, y(value)]);
    const now = Math.round(values.at(-1));

    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(PAD, zero);
    ctx.lineTo(WIDTH - PAD, zero);
    ctx.lineWidth = 1;
    ctx.strokeStyle = colors.border;
    ctx.stroke();
    ctx.setLineDash([]);

    write(ctx, 'avg', PAD, zero - 4, { weight: 600, size: 10, color: colors.muted });
    drawArea(ctx, points, zero, colors);
    drawMarker(ctx, ...points.at(-1), signed(now), colors);
    drawAxis(ctx, chart, colors, bottom);
}

const CHARTS = { patch: drawSpark, histogram: drawHistogram, luck: drawLuck };

const FLIP_STEP = 14;
const MOTIF_STEP = 18;

function drawFlips(ctx, flips, colors, y, right, motif) {
    if (!flips.length) return;

    const won = flips.filter(Boolean).length;
    const record = `${won}W · ${flips.length - won}L`;

    write(ctx, '50:50s', PAD, y - 3, { weight: 700, size: 10, color: colors.muted });
    write(ctx, record, PAD, y + 11, { weight: 700, size: 12, color: colors.text, family: MONO });

    ctx.font = font(700, 12, MONO);

    const left = PAD + Math.max(textWidth(ctx, '50:50s', 700, 10), ctx.measureText(record).width) + 24;
    const width = right - left;
    const drawMotif = flipDrawer(motif, colors);
    const step = drawMotif ? MOTIF_STEP : FLIP_STEP;

    if (flips.length * step <= width) {
        flips.forEach((isWon, index) => {
            if (drawMotif) {
                drawMotif(ctx, left + step / 2 + index * step, y, isWon, index);
                return;
            }

            const x = left + 5.5 + index * step;

            if (isWon) {
                circle(ctx, x, y, 5.5);
                ctx.fillStyle = colors.won;
                ctx.fill();
            } else {
                circle(ctx, x, y, 4.5);
                ctx.lineWidth = 2;
                ctx.strokeStyle = colors.lost;
                ctx.stroke();
            }
        });

        return;
    }

    const gap = flips.length > 90 ? 0 : 1;
    const segment = (width - gap * (flips.length - 1)) / flips.length;
    const bottom = y + 8;

    flips.forEach((isWon, index) => {
        const height = isWon ? 16 : 6;

        ctx.fillStyle = isWon ? colors.won : colors.lost;
        ctx.fillRect(left + index * (segment + gap), bottom - height, segment, height);
    });
}

function textWidth(ctx, text, weight, size) {
    ctx.font = font(weight, size);

    return ctx.measureText(String(text ?? '')).width;
}

function drawSticker(ctx, image, card) {
    const height = STICKER_HEIGHT;
    const width = Math.min(STICKER_MAX_WIDTH, (image.naturalWidth / image.naturalHeight) * height || height);
    const leftEnd = PAD + Math.max(textWidth(ctx, card.title, 800, 27), textWidth(ctx, card.subtitle, 600, 13));
    const rightStart =
        WIDTH - PAD - Math.max(textWidth(ctx, card.topCount, 800, 36), textWidth(ctx, card.topNoun, 600, 12));
    const centered = (leftEnd + rightStart) / 2 - width / 2;
    const x = Math.min(rightStart - STICKER_GAP - width, Math.max(PAD + STICKER_MIN_TEXT, centered));

    ctx.drawImage(image, x, STICKER_CENTER - height / 2, width, height);

    return x - PAD - STICKER_GAP;
}

export async function drawShareCard(canvas, card, colors) {
    await Promise.all([600, 700, 800].map((weight) => document.fonts.load(font(weight, 16)))).catch(() => null);

    const ctx = canvas.getContext('2d');
    const scope = wrapLines(ctx, card.scope, CONTENT, SCOPE_LINES);
    const { chips, rows } = layoutChips(card.lucky);
    const headerBottom = scope.length ? 108 + (scope.length - 1) * 17 : 89;
    const statsY = headerBottom + 51;
    const chipsTop = statsY + 40;
    const chipsBottom = chipsTop + rows * CHIP_HEIGHT + (rows - 1) * CHIP_GAP;
    const chartLabelY = chipsBottom + 30;
    const chartTop = chartLabelY + 12;
    const chartBottom = chartTop + CHART_HEIGHT;
    const footerY = chartBottom + 50;
    const height = footerY + 34;

    canvas.width = WIDTH * SCALE;
    canvas.height = height * SCALE;

    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.clearRect(0, 0, WIDTH, height);

    ctx.beginPath();
    ctx.roundRect(0.5, 0.5, WIDTH - 1, height - 1, 18);
    ctx.fillStyle = colors.panel;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = colors.border;
    ctx.stroke();

    const headerWidth = card.sticker ? drawSticker(ctx, card.sticker, card) : CONTENT - 130;

    write(ctx, card.title, PAD, 64, { weight: 800, size: 27, color: colors.text, maxWidth: headerWidth });
    write(ctx, card.subtitle, PAD, 89, { weight: 600, size: 13, color: colors.muted, maxWidth: headerWidth });
    scope.forEach((line, index) =>
        write(ctx, line, PAD, 108 + index * 17, { weight: 600, size: 13, color: colors.muted }),
    );
    write(ctx, card.topCount, WIDTH - PAD, 66, { weight: 800, size: 36, color: colors.top, align: 'right' });
    write(ctx, card.topNoun, WIDTH - PAD, 89, { weight: 600, size: 12, color: colors.muted, align: 'right' });

    const column = CONTENT / card.stats.length;

    card.stats.forEach((stat, index) => {
        const x = PAD + index * column + column / 2;
        const common = { align: 'center', maxWidth: column - 8 };

        write(ctx, stat.value, x, statsY, { ...common, weight: 800, size: 20, color: colors.accent });
        write(ctx, stat.label, x, statsY + 19, { ...common, weight: 600, size: 11, color: colors.muted });
    });

    drawChips(ctx, chips, colors, chipsTop);

    write(ctx, card.chart.label, PAD, chartLabelY, { weight: 700, size: 12, color: colors.muted });
    CHARTS[card.chart.kind]?.(ctx, card.chart, colors, chartTop, chartBottom);

    drawFlips(
        ctx,
        card.flips,
        colors,
        footerY - 4,
        WIDTH - PAD - textWidth(ctx, 'Made with Gacha Manager', 700, 12) - 20,
        card.motif,
    );

    write(ctx, 'Made with Gacha Manager', WIDTH - PAD, footerY, {
        weight: 700,
        size: 12,
        color: colors.muted,
        align: 'right',
    });
}

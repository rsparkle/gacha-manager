const WIDTH = 640;
const HEIGHT = 400;
const PAD = 32;
const SCALE = 2;
const FONT = '"Nunito Variable", "Nunito", sans-serif';

function font(weight, size) {
    return `${weight} ${size}px ${FONT}`;
}

function fit(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;

    let cut = text;

    while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);

    return `${cut}…`;
}

function write(ctx, text, x, y, { weight = 700, size = 14, color, align = 'left', maxWidth = Infinity }) {
    ctx.font = font(weight, size);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(fit(ctx, String(text), maxWidth), x, y);
}

function circle(ctx, x, y, radius) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
}

function drawMedals(ctx, card, colors, y) {
    const radius = 16;
    const step = 37;

    card.medals.forEach((medal, index) => {
        const x = PAD + radius + index * step;

        circle(ctx, x, y, radius);
        ctx.fillStyle = colors.bg;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = colors.kinds[medal.kind] ?? colors.border;
        ctx.stroke();

        ctx.font = font(800, 11);
        ctx.fillStyle = colors.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(medal.text, x, y + 1);
    });

    if (card.extra > 0) {
        const x = PAD + radius + card.medals.length * step;

        circle(ctx, x, y, radius);
        ctx.fillStyle = colors.border;
        ctx.fill();

        ctx.font = font(800, 11);
        ctx.fillStyle = colors.muted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`+${card.extra}`, x, y + 1);
    }
}

function drawSpark(ctx, values, colors, top, bottom) {
    if (values.length < 2) return;

    const max = Math.max(1, ...values);
    const step = (WIDTH - PAD * 2) / (values.length - 1);
    const points = values.map((value, index) => [PAD + index * step, bottom - (value / max) * (bottom - top)]);

    ctx.beginPath();
    points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineTo(WIDTH - PAD, bottom);
    ctx.lineTo(PAD, bottom);
    ctx.closePath();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = colors.accent;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.beginPath();
    points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = colors.accent;
    ctx.stroke();
}

function drawFlips(ctx, flips, colors, y, maxWidth) {
    const step = 16;
    const shown = flips.slice(-Math.floor(maxWidth / step));

    shown.forEach((won, index) => {
        circle(ctx, PAD + 6 + index * step, y, 5.5);

        if (won) {
            ctx.fillStyle = colors.kinds.won;
            ctx.fill();
        } else {
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = colors.muted;
            ctx.stroke();
        }
    });
}

export async function drawShareCard(canvas, card, colors) {
    await Promise.all([600, 700, 800].map((weight) => document.fonts.load(font(weight, 16)))).catch(() => null);

    canvas.width = WIDTH * SCALE;
    canvas.height = HEIGHT * SCALE;

    const ctx = canvas.getContext('2d');

    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    ctx.beginPath();
    ctx.roundRect(0.5, 0.5, WIDTH - 1, HEIGHT - 1, 18);
    ctx.fillStyle = colors.panel;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = colors.border;
    ctx.stroke();

    write(ctx, card.title, PAD, 64, { weight: 800, size: 27, color: colors.text, maxWidth: WIDTH - PAD * 2 - 130 });
    write(ctx, card.subtitle, PAD, 89, { weight: 600, size: 13, color: colors.muted, maxWidth: WIDTH - PAD * 2 - 130 });
    write(ctx, card.topCount, WIDTH - PAD, 66, { weight: 800, size: 36, color: colors.kinds.won, align: 'right' });
    write(ctx, card.topNoun, WIDTH - PAD, 89, { weight: 600, size: 12, color: colors.muted, align: 'right' });

    const column = (WIDTH - PAD * 2) / card.stats.length;

    card.stats.forEach((stat, index) => {
        const x = PAD + index * column;

        write(ctx, stat.value, x, 140, { weight: 800, size: 20, color: colors.text, maxWidth: column - 8 });
        write(ctx, stat.label, x, 159, { weight: 600, size: 11, color: colors.muted, maxWidth: column - 8 });
    });

    drawMedals(ctx, card, colors, 200);
    drawSpark(ctx, card.spark, colors, 240, 312);
    drawFlips(ctx, card.flips, colors, 362, WIDTH - PAD * 2 - 190);

    write(ctx, 'Made with Gacha Manager', WIDTH - PAD, 366, {
        weight: 700,
        size: 12,
        color: colors.muted,
        align: 'right',
    });
}

export function canvasBlob(canvas) {
    return new Promise((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create image'))), 'image/png'),
    );
}

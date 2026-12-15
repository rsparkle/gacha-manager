const RESOLUTION = 2;
const CALYX = [
    [50, 0],
    [61, 35],
    [98, 35],
    [68, 57],
    [79, 91],
    [50, 70],
    [21, 91],
    [32, 57],
    [2, 35],
    [39, 35],
];

function disc(ctx, x, y, radius) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
}

function drawContain(ctx, image, x, y, size) {
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    const scale = size / Math.max(width, height);

    ctx.drawImage(image, x - (width * scale) / 2, y - (height * scale) / 2, width * scale, height * scale);
}

function offscreen(image, size) {
    const canvas = document.createElement('canvas');

    canvas.width = Math.ceil(size * RESOLUTION);
    canvas.height = canvas.width;

    const context = canvas.getContext('2d');

    drawContain(context, image, canvas.width / 2, canvas.height / 2, canvas.width);

    return { canvas, context };
}

function tinted(image, color, size) {
    const { canvas, context } = offscreen(image, size);

    context.globalCompositeOperation = 'source-in';
    context.fillStyle = color;
    context.fillRect(0, 0, canvas.width, canvas.height);

    return canvas;
}

function dimmed(image, size) {
    const { canvas, context } = offscreen(image, size);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const { data } = pixels;

    for (let i = 0; i < data.length; i += 4) {
        const light = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) * 0.5;

        data[i] = light;
        data[i + 1] = light;
        data[i + 2] = light;
    }

    context.putImageData(pixels, 0, 0);

    return canvas;
}

function drawCalyx(ctx, x, top, color) {
    const width = 8;
    const height = 5.5;

    ctx.beginPath();
    CALYX.forEach(([px, py], index) => {
        const cx = x - width / 2 + (px / 100) * width;
        const cy = top + (py / 100) * height;

        if (index) ctx.lineTo(cx, cy);
        else ctx.moveTo(cx, cy);
    });
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
}

function drawShine(ctx, x, y, radius, alpha) {
    ctx.globalAlpha = alpha;
    disc(ctx, x - 1.8, y - 1.8, radius);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.globalAlpha = 1;
}

const MASKS = ['mask-1', 'mask-2', 'mask-3', 'mask-4'];
const MIYABI_LEAN = Math.tan((20 * Math.PI) / 180) * 8;

const FLIP_MOTIFS = {
    nikki: {
        assets: ['star-pink', 'star-outline'],
        prepare: (images, colors) =>
            images['star-pink'] && images['star-outline']
                ? { won: images['star-pink'], lost: tinted(images['star-outline'], colors.dim || colors.muted, 16) }
                : null,
        draw: (ctx, x, y, isWon, index, stars) => drawContain(ctx, isWon ? stars.won : stars.lost, x, y, 16),
    },
    sparkle: {
        assets: MASKS,
        prepare: (images) => {
            const masks = MASKS.map((name) => images[name]).filter(Boolean);

            return masks.length ? { masks, faded: masks.map((mask) => dimmed(mask, 17)) } : null;
        },
        draw: (ctx, x, y, isWon, index, { masks, faded }) => {
            const i = index % masks.length;

            if (isWon) {
                drawContain(ctx, masks[i], x, y, 17);
                return;
            }

            ctx.globalAlpha = 0.3;
            drawContain(ctx, faded[i], x, y, 17);
            ctx.globalAlpha = 1;
        },
    },
    lacrimosa: {
        prepare: (images, colors) => ({ fruit: colors.accent, stem: colors.stem || colors.done }),
        draw: (ctx, x, y, isWon, index, { fruit, stem }) => {
            disc(ctx, x, y, isWon ? 5.5 : 4.8);

            if (isWon) {
                ctx.fillStyle = fruit;
                ctx.fill();
                ctx.lineWidth = 1.2;
                ctx.strokeStyle = '#ffffff';
                ctx.stroke();
                drawShine(ctx, x, y, 1.2, 0.5);
            } else {
                ctx.lineWidth = 1.5;
                ctx.strokeStyle = fruit;
                ctx.stroke();
            }

            drawCalyx(ctx, x, y - 10, stem);
        },
    },
    furina: {
        prepare: (images, colors) => ({
            deep: colors.accent,
            water: colors.water || colors.accent,
            glow: colors.glow || 'transparent',
        }),
        draw: (ctx, x, y, isWon, index, { deep, water, glow }) => {
            disc(ctx, x, y, 5.2);

            if (isWon) {
                const gradient = ctx.createRadialGradient(x, y, 0, x, y, 5.2);

                gradient.addColorStop(0.5, deep);
                gradient.addColorStop(1, water);
                ctx.save();
                ctx.shadowColor = glow;
                ctx.shadowBlur = 5;
                ctx.fillStyle = gradient;
                ctx.fill();
                ctx.restore();
                ctx.lineWidth = 1.5;
                ctx.strokeStyle = water;
                ctx.stroke();
                drawShine(ctx, x, y, 1.5, 0.75);
                return;
            }

            ctx.globalAlpha = 0.06;
            ctx.fillStyle = water;
            ctx.fill();
            ctx.globalAlpha = 0.55;
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = water;
            ctx.stroke();
            ctx.globalAlpha = 1;
            drawShine(ctx, x, y, 1.2, 0.45);
        },
    },
    miyabi: {
        prepare: (images, colors) => ({ slash: colors.slash || colors.accent, outline: colors.dim || colors.muted }),
        draw: (ctx, x, y, isWon, index, { slash, outline }) => {
            ctx.beginPath();
            ctx.moveTo(x - 3 + MIYABI_LEAN, y - 8);
            ctx.lineTo(x + 3 + MIYABI_LEAN, y - 8);
            ctx.lineTo(x + 3 - MIYABI_LEAN, y + 8);
            ctx.lineTo(x - 3 - MIYABI_LEAN, y + 8);
            ctx.closePath();

            if (isWon) {
                ctx.fillStyle = slash;
                ctx.fill();
                return;
            }

            ctx.lineWidth = 1.5;
            ctx.strokeStyle = outline;
            ctx.stroke();
        },
    },
};

export const flipAssets = (theme) => FLIP_MOTIFS[theme]?.assets ?? [];

export function flipDrawer(motif, colors) {
    const entry = FLIP_MOTIFS[motif?.theme];
    const state = entry?.prepare(motif.images ?? {}, colors);

    if (!state) return null;

    return (ctx, x, y, isWon, index) => entry.draw(ctx, x, y, isWon, index, state);
}

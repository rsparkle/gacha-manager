import { fullCopyLabel, isNova, seededRandom } from '../../shared/pulls/galaxy.js';
import { clamp, formatPulls } from '../../shared/pulls/format.js';
import { font } from './canvasFont.js';

const TAU = Math.PI * 2;
const TILT = 0.58;

const NEBULA_PALETTE = ['#3fd6c6', '#f06fa0', '#4aa3ff', '#f2b53a', '#9085e9', '#5be08a'];
const COMET = '#eaf6ff';
const AURORA = ['#5be08a', '#3fd6c6', '#4aa3ff', '#9a6bff'];

const PALETTE = {
    bg: '#070a13',
    avatar: '#1a2136',
    text: '#e7eaf6',
    muted2: '#aab6d6',
    accent: '#93b6ff',
    mid: '#b59cff',
};
const GLOW = '#f2c46b';
const STAR_GLOW = [
    [0, 'rgba(242, 196, 107, 0.5)'],
    [1, 'rgba(242, 196, 107, 0)'],
];
const STORM_GLOW = [
    [0, 'rgba(120, 70, 230, 0.22)'],
    [1, 'rgba(60, 20, 140, 0)'],
];
const NOVA = '#ffd27a';
const NOVA_HOT = '#fff3d6';
const NOVA_PERIOD = 3;
const NOVA_REST = 0.22;
const NOVA_HOVER_DIM = 0.35;
const NOVA_GLOW = [
    [0, 'rgba(255, 210, 122, 0.5)'],
    [1, 'rgba(255, 210, 122, 0)'],
];
const NOVA_CORE = [
    [0, 'rgba(255, 243, 214, 0.9)'],
    [1, 'rgba(255, 243, 214, 0)'],
];
const COMET_GLOW = [
    [0, 'rgba(200, 230, 255, 0.55)'],
    [1, 'rgba(120, 180, 255, 0)'],
];
const palettes = new Map();

export function galaxyPalette(colors = {}) {
    const nebula = NEBULA_PALETTE.map((color, i) => colors.nebula?.[i] || color);
    const dust = colors.dust || PALETTE.muted2;
    const glow = colors.glow || PALETTE.accent;
    const mid = colors.mid || PALETTE.mid;
    const key = [...nebula, dust, glow, mid].join('|');
    let palette = palettes.get(key);

    if (palette) return palette;

    palette = {
        nebulaGlows: nebula.map((color) => [
            [0, rgba(color, 64 / 255)],
            [1, rgba(color, 0)],
        ]),
        dust,
        glow,
        mid,
    };
    palettes.set(key, palette);

    return palette;
}

const ARMS = (() => {
    const random = seededRandom(1999);

    return Array.from({ length: 900 }, (_, i) => {
        const t = random();

        return {
            rho: 0.06 + 0.94 * Math.pow(t, 0.85),
            theta: (i % 2) * Math.PI + t * 3.6 * Math.PI + (random() - 0.5) * (0.9 - t * 0.4),
            size: 0.6 + random() * 0.9,
            alpha: 0.18 + random() * 0.35,
        };
    });
})();

function rgb(color) {
    const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(String(color).trim())?.[1];

    if (!hex) return [200, 210, 230];

    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;

    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}

const rgba = (color, alpha) => `rgba(${rgb(color).join(', ')}, ${alpha})`;

const kindColor = (pull, theme) => theme.kinds[pull.kind] ?? theme.kinds.other;

const MID_ICONS = { scale: [1.8, 2.3], spacing: [11, 16] };
const LOW_ICONS = { scale: [3.2, 4], spacing: [24, 30] };
const MAX_SPACING = 36;
const MIN_ZOOM_LIMIT = 5;
const FOCUS_ZOOM = 3.5;
const DEPTH_LEVELS = 8;

const ramp = (value, [from, to]) => clamp((value - from) / (to - from), 0, 1);

const iconLevel = (level, scale, spacing) => Math.min(ramp(scale, level.scale), ramp(spacing, level.spacing));
const EDGE = 30;

export function galaxyFrame(width, height, big) {
    return {
        cx: width / 2,
        cy: height / 2 + (big ? 10 : 4),
        R: Math.max(10, Math.min(width / 2 - (big ? 40 : 14), (height / 2 - (big ? 40 : 12)) / TILT)),
    };
}

const pullSpacing = (count, R) => R * Math.sqrt((Math.PI * TILT) / Math.max(1, count));

export const zoomLimit = (count, R) => Math.max(MIN_ZOOM_LIMIT, MAX_SPACING / pullSpacing(count, R));

export function focusCamera(width, height, model, index, phi) {
    const { cx, cy, R } = galaxyFrame(width, height, true);
    const { theta, r } = model.geometry[index];
    const angle = theta + phi;

    return {
        scale: FOCUS_ZOOM,
        ox: cx - width / 2 + Math.cos(angle) * r * R,
        oy: cy - height / 2 + Math.sin(angle) * r * R * TILT,
    };
}

export function panLimit(width, height, R, scale) {
    return {
        x: Math.max(0, R - width / 2 / scale),
        y: Math.max(0, R * TILT - height / 2 / scale + 20),
    };
}

const visible = (point, width, height) =>
    point.x > -EDGE && point.x < width + EDGE && point.y > -EDGE && point.y < height + EDGE;

function drawDisc(ctx, x, y, r, style) {
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
}

const SKY_LEVELS = 12;
const SKY_MAX_ALPHA = 0.6;
const SPRITE = 128;
const sprites = new Map();

function glowSprite(stops) {
    let sprite = sprites.get(stops);

    if (!sprite) {
        sprite = document.createElement('canvas');
        sprite.width = SPRITE;
        sprite.height = SPRITE;

        const context = sprite.getContext('2d');
        const half = SPRITE / 2;
        const gradient = context.createRadialGradient(half, half, 0, half, half, half);

        for (const [offset, color] of stops) gradient.addColorStop(offset, color);

        drawDisc(context, half, half, half, gradient);
        sprites.set(stops, sprite);
    }

    return sprite;
}

function drawGlow(ctx, x, y, r, stops, alpha = 1) {
    if (r <= 0 || alpha <= 0) return;

    const previous = ctx.globalAlpha;

    ctx.globalAlpha = previous * alpha;
    ctx.drawImage(glowSprite(stops), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = previous;
}

function strokeCross(ctx, x, y, size) {
    ctx.beginPath();
    ctx.moveTo(x - size, y);
    ctx.lineTo(x + size, y);
    ctx.moveTo(x, y - size);
    ctx.lineTo(x, y + size);
    ctx.stroke();
}

function drawPortrait(
    ctx,
    x,
    y,
    r,
    pull,
    { icon, theme, ring, lit = false, halo = 1.5, lineWidth = r >= 7 ? 2 : 1.5, initial = true },
) {
    if (halo) drawDisc(ctx, x, y, r + halo, lit ? theme.text : theme.bg);

    drawDisc(ctx, x, y, r, theme.avatar);

    if (icon) {
        const iconWidth = icon.naturalWidth ?? icon.width;
        const iconHeight = icon.naturalHeight ?? icon.height;
        const size = Math.min(iconWidth, iconHeight);

        ctx.save();
        ctx.clip();
        ctx.drawImage(icon, (iconWidth - size) / 2, (iconHeight - size) / 2, size, size, x - r, y - r, r * 2, r * 2);
        ctx.restore();
    } else if (initial) {
        ctx.fillStyle = theme.text;
        ctx.font = font(700, (r * 1.05).toFixed(1));
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(pull.name ?? '?').slice(0, 1), x, y + 0.5);
    }

    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = ring;
    ctx.stroke();
}

const MAX_DPR = 1.5;

export const surfaceDpr = () => Math.min(MAX_DPR, window.devicePixelRatio || 1);

export function surfaceFor(
    canvas,
    { width = canvas.clientWidth || 600, height = canvas.clientHeight || 150, dpr = surfaceDpr() } = {},
) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    return { canvas, ctx: canvas.getContext('2d'), width, height, dpr };
}

function drawBackground(ctx, model, { width, height, time, big, theme, camera }) {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, width, height);

    const size = big ? 1 : 0.7;
    const levels = [];

    for (const star of model.background) {
        const fade = star.fade ? ramp(camera.scale, star.fade) : 1;

        if (fade <= 0) continue;

        const spread = 1 + (camera.scale - 1) * star.depth;
        const spanX = width * spread;
        const spanY = height * spread;
        const x = width / 2 + (star.x - 0.5) * spanX - camera.ox * star.depth * camera.scale;
        const y = height / 2 + (star.y - 0.5) * spanY - camera.oy * star.depth * camera.scale;
        const px = ((x % spanX) + spanX) % spanX;
        const py = ((y % spanY) + spanY) % spanY;

        if (px > width + 2 || py > height + 2) continue;

        const grow = 1 + (spread - 1) * 0.35;
        const twinkle = 0.12 + 0.25 * (0.5 + 0.5 * Math.sin(time * 1.3 + star.phase)) * (star.r / 1.4);
        const alpha = twinkle * fade * star.bright * Math.min(1.6, grow);
        const level = Math.min(SKY_LEVELS - 1, Math.floor((alpha / SKY_MAX_ALPHA) * SKY_LEVELS));

        (levels[level] ??= new Path2D()).rect(px, py, star.r * size * grow, star.r * size * grow);
    }

    fillLevels(ctx, levels, theme.text, (level) => ((level + 0.5) / SKY_LEVELS) * SKY_MAX_ALPHA);
}

const AURORA_STOPS = AURORA.map(rgb);
const AURORA_BASE = AURORA_STOPS[0].join(', ');
const AURORA_TOP = AURORA_STOPS.at(-1).join(', ');

function auroraColor(t) {
    const position = (((t % 1) + 1) % 1) * (AURORA_STOPS.length - 1);
    const i = Math.floor(position);
    const from = AURORA_STOPS[i];
    const to = AURORA_STOPS[Math.min(i + 1, AURORA_STOPS.length - 1)];

    return from.map((value, c) => Math.round(value + (to[c] - value) * (position - i)));
}

function drawAurora(ctx, { cx, cy, R, time, big, detail }) {
    const fade = 1 - ramp(detail.scale, AURORA_FADE);

    if (fade <= 0) return;

    const step = (Math.PI * R) / CURTAIN.length;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const [k, strip] of CURTAIN.entries()) {
        const angle = strip.angle + Math.sin(time * 0.7 + strip.wave * 0.23) * 0.024;
        const x = cx + Math.cos(angle) * R * 1.04 + Math.sin(time * 0.9 + strip.phase) * (big ? 3 : 1.5);
        const y = cy + Math.sin(angle) * R * 1.04 * TILT;
        const edge = Math.sin(angle - Math.PI) * fade;
        const reach = R * (0.22 + 0.12 * Math.sin(time * 0.8 + strip.wave * 0.35)) * strip.height * (0.5 + 0.5 * edge);
        const height = Math.min(Math.max(R * 0.12, y - 4), reach);
        const gradient = ctx.createLinearGradient(x, y, x, y - height);

        gradient.addColorStop(0, `rgba(${AURORA_BASE}, 0)`);
        gradient.addColorStop(0.12, `rgba(${AURORA_BASE}, ${0.088 * edge})`);
        gradient.addColorStop(
            0.55,
            `rgba(${auroraColor(k / CURTAIN.length + time * 0.02).join(', ')}, ${0.044 * edge})`,
        );
        gradient.addColorStop(1, `rgba(${AURORA_TOP}, 0)`);
        ctx.fillStyle = gradient;

        for (const width of STRIP_WIDTHS) ctx.fillRect(x - step * width, y - height, step * width * 2, height);
    }

    ctx.restore();
}

function drawNebulae(ctx, model, { cx, cy, R, time, phi, big, labels, theme }, hits) {
    const glows = theme.galaxy.nebulaGlows;

    for (const nebula of model.nebulae) {
        const angle = nebula.angle + phi * 0.5;
        const nx = cx + Math.cos(angle) * nebula.radius * R;
        const ny = cy + Math.sin(angle) * nebula.radius * R * TILT;
        const stops = glows[nebula.color % glows.length];

        for (const blob of nebula.blobs) {
            const x = nx + (blob.dx + Math.sin(time * 0.3 + blob.phase) * 0.02) * R;
            const y = ny + (blob.dy + Math.cos(time * 0.25 + blob.phase) * 0.015) * R;

            drawGlow(ctx, x, y, blob.r * R, stops);
        }

        if (big) {
            hits.push({
                x: nx,
                y: ny,
                r: 0.16 * R,
                key: `nebula-${nebula.period.index}`,
                info: {
                    title: `Nebula · saved through ${nebula.period.label}`,
                    text: `No pulls on ${labels.banner} during ${labels.period} ${nebula.period.label}`,
                },
            });
        }
    }
}

const AURORA_FADE = [1.5, 2.5];
const STRIP_WIDTHS = [1.1, 0.5];
const CURTAIN_STRIPS = 56;

const CURTAIN = (() => {
    const random = seededRandom(2024);

    return Array.from({ length: CURTAIN_STRIPS }, (_, k) => ({
        angle: Math.PI * 1.02 + (k / (CURTAIN_STRIPS - 1)) * Math.PI * 0.96,
        wave: (k * 80) / CURTAIN_STRIPS,
        height: 0.6 + random() * 0.5,
        phase: random() * 6,
    }));
})();

function drawCore(ctx, model, { cx, cy, R, theme }) {
    const lucky = model.pct ?? 0.5;
    const reach = R * (0.36 + 0.12 * lucky);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);

    gradient.addColorStop(0, model.traits.core ? rgba(theme.kinds.won, 0.65) : 'rgba(255, 236, 200, 0.55)');
    gradient.addColorStop(0.25, rgba(GLOW, 0.16 + 0.1 * lucky));
    gradient.addColorStop(0.6, rgba(theme.accent, 0.07));
    gradient.addColorStop(1, rgba(theme.accent, 0));

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, TILT);
    drawDisc(ctx, 0, 0, reach, gradient);
    ctx.restore();
}

const ARM_BUCKET = 1.25;
const ARM_CACHE_RADIUS = 700;
const ARM_CACHE_LIMIT = 4;
const armSprites = new Map();

const grainAlpha = (level) => (level + 0.5) / 10;

function fillGrains(ctx, grow, color, place) {
    const levels = [];

    for (const grain of ARMS) {
        const point = place(grain);

        if (!point) continue;

        const size = grain.size * grow;

        (levels[Math.floor(grain.alpha * 10)] ??= new Path2D()).rect(point[0], point[1], size, size);
    }

    fillLevels(ctx, levels, color, grainAlpha);
}

function armSprite(radius, grow, color) {
    const key = `${radius.toFixed(2)}|${grow}|${color}`;
    let sprite = armSprites.get(key);

    if (sprite) {
        armSprites.delete(key);
        armSprites.set(key, sprite);

        return sprite;
    }

    const half = Math.ceil(radius) + 4;
    const canvas = document.createElement('canvas');

    canvas.width = half * 2;
    canvas.height = half * 2;

    fillGrains(canvas.getContext('2d'), grow, color, (grain) => [
        half + Math.cos(grain.theta) * grain.rho * radius,
        half + Math.sin(grain.theta) * grain.rho * radius,
    ]);
    sprite = { canvas, half };
    armSprites.set(key, sprite);

    if (armSprites.size > ARM_CACHE_LIMIT) armSprites.delete(armSprites.keys().next().value);

    return sprite;
}

function drawArms(ctx, { cx, cy, R, phi, big, width, height, detail, theme }) {
    const grow = Math.round(Math.min(2, 1 + (detail.scale - 1) * 0.1) * (big ? 1 : 0.6) * 10) / 10;
    const radius = ARM_BUCKET ** Math.round(Math.log(R) / Math.log(ARM_BUCKET));

    if (radius <= ARM_CACHE_RADIUS) {
        const { canvas, half } = armSprite(radius, grow, theme.muted2);
        const fit = R / radius;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(fit, fit * TILT);
        ctx.rotate(phi);
        ctx.drawImage(canvas, -half, -half);
        ctx.restore();

        return;
    }

    fillGrains(ctx, grow, theme.muted2, (grain) => {
        const angle = grain.theta + phi;
        const x = cx + grain.rho * R * Math.cos(angle);
        const y = cy + grain.rho * R * Math.sin(angle) * TILT;

        return x < -4 || y < -4 || x > width + 4 || y > height + 4 ? null : [x, y];
    });
}

const depthLevel = (depth) => Math.min(DEPTH_LEVELS - 1, Math.floor(((depth + 1) / 2) * DEPTH_LEVELS));
const levelDepth = (level) => ((level + 0.5) / DEPTH_LEVELS) * 2 - 1;

function fillLevels(ctx, levels, color, alphaOf) {
    const [r, g, b] = rgb(color);

    levels.forEach((path, level) => {
        if (!path) return;

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alphaOf(level)})`;
        ctx.fill(path);
    });
}

function drawSpiral(ctx, model, points, { big, theme, width, height, detail, image, pointer }, hits) {
    const dust = (big ? 0.22 : 0.14) * (1 - detail.low);
    const lowRadius = clamp(detail.spacing * 0.3, 5, 10);
    const lowRing = rgba(theme.muted2, 0.55);
    const midRadius = clamp(detail.spacing * 0.32, 6, 10);
    const low = [];
    const mid = [];

    for (const entry of model.entries) {
        if (entry.pull.rank && entry.pull.rank !== 'mid') continue;

        const point = points[entry.j];

        if (big && !visible(point, width, height)) continue;

        (entry.pull.rank ? mid : low).push(entry);
    }

    if (dust > 0) {
        const levels = [];

        for (const entry of low) {
            const point = points[entry.j];
            const size = (big ? 1.3 : 0.8) * (1 + 0.3 * point.depth);
            const level = depthLevel(point.depth);

            (levels[level] ??= new Path2D()).rect(point.x - size / 2, point.y - size / 2, size, size);
        }

        fillLevels(ctx, levels, theme.muted2, (level) => dust * (0.7 + 0.3 * levelDepth(level)));
    }

    if (detail.low > 0) {
        ctx.globalAlpha = detail.low;

        for (const entry of low) {
            const point = points[entry.j];

            drawPortrait(ctx, point.x, point.y, lowRadius, entry.pull, { icon: image(entry), theme, ring: lowRing });
        }

        ctx.globalAlpha = 1;
    }

    if (detail.mid < 1) {
        const levels = [];
        const halos = [];

        for (const entry of mid) {
            const point = points[entry.j];
            const radius = (big ? 2.1 : 1.3) * (1 + 0.25 * point.depth);
            const level = depthLevel(point.depth);
            const path = (levels[level] ??= new Path2D());

            path.moveTo(point.x + radius, point.y);
            path.arc(point.x, point.y, radius, 0, TAU);

            const halo = (halos[level] ??= new Path2D());

            halo.moveTo(point.x + radius * 3, point.y);
            halo.arc(point.x, point.y, radius * 3, 0, TAU);
        }

        fillLevels(ctx, halos, theme.mid, (level) => (0.1 + 0.06 * levelDepth(level)) * (1 - detail.mid));
        fillLevels(ctx, levels, theme.mid, (level) => (0.55 + 0.3 * levelDepth(level)) * (1 - detail.mid));
    }

    if (detail.mid > 0) {
        ctx.globalAlpha = detail.mid;

        for (const entry of mid) {
            const point = points[entry.j];

            drawPortrait(ctx, point.x, point.y, midRadius, entry.pull, { icon: image(entry), theme, ring: theme.mid });
        }

        ctx.globalAlpha = 1;
    }

    if (!big || !pointer) return;

    if (detail.low > 0.5) {
        for (const entry of low) {
            const point = points[entry.j];

            hits.push({ x: point.x, y: point.y, r: lowRadius + 2, entry, key: entry.pull.id });
        }
    }

    for (const entry of mid) {
        const point = points[entry.j];

        hits.push({ x: point.x, y: point.y, r: detail.mid > 0.5 ? midRadius + 3 : 5, entry, key: entry.pull.id });
    }
}

function drawStorm(ctx, model, points, { R, time, big }, hits) {
    const storm = model.traits.storm;

    if (!storm) return;

    const spots = storm.items.map((entry) => points[entry.j]);
    const sx = spots.reduce((sum, point) => sum + point.x, 0) / spots.length;
    const sy = spots.reduce((sum, point) => sum + point.y, 0) / spots.length;
    const SR = R * (big ? 0.16 : 0.18);

    for (let k = 0; k < (big ? 28 : 14); k++) {
        const angle = k * 2.4 + time * (0.4 + (k % 3) * 0.15);
        const orbit = SR * (0.3 + (k % 7) / 7);
        const x = sx + Math.cos(angle) * orbit;
        const y = sy + Math.sin(angle) * orbit * TILT;

        drawGlow(ctx, x, y, SR * (0.25 + (k % 4) * 0.08), STORM_GLOW);
    }

    if (Math.sin(time * 2.3) > 0.93 || Math.sin(time * 3.7 + 1) > 0.97) {
        let x = sx - SR * 0.4;
        let y = sy - SR * 0.4;

        ctx.strokeStyle = 'rgba(220, 200, 255, 0.85)';
        ctx.lineWidth = big ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(x, y);

        for (let k = 0; k < 5; k++) {
            x += SR * 0.18 + Math.sin(k * 7 + time) * SR * 0.1;
            y += SR * 0.16 * (k % 2 ? -0.4 : 1.2);
            ctx.lineTo(x, y);
        }

        ctx.stroke();
    }

    if (big) hits.push({ x: sx, y: sy, r: SR, key: 'storm', info: { title: 'Dark storm', text: storm.detail } });
}

const binaryOrbit = ({ big, detail }) => (big ? 17 * Math.min(1.8, Math.sqrt(detail.scale)) : 8);

function starPoints(model, points, frame) {
    const stars = [...points];
    const orbit = binaryOrbit(frame);
    const angle = frame.time * 1.4;
    const dx = Math.cos(angle) * orbit;
    const dy = Math.sin(angle) * orbit * 0.55;

    for (const [first, second] of model.traits.binary?.items ?? []) {
        const mx = (points[first.j].x + points[second.j].x) / 2;
        const my = (points[first.j].y + points[second.j].y) / 2;

        stars[first.j] = { ...points[first.j], x: mx + dx, y: my + dy };
        stars[second.j] = { ...points[second.j], x: mx - dx, y: my - dy };
    }

    return stars;
}

const SPARK_PERIOD = 5;
const SPARK_REST = 0.75;
const SPARK_SHARE = 0.6;

function constellationTrail(constellation, stars, frame) {
    const spots = constellation.items.map((entry) => stars[entry.j]);
    const lengths = [0];

    for (let i = 1; i < spots.length; i++) {
        lengths.push(lengths[i - 1] + Math.hypot(spots[i].x - spots[i - 1].x, spots[i].y - spots[i - 1].y));
    }

    const total = lengths.at(-1);
    const u = frame.still ? SPARK_REST : (frame.time / SPARK_PERIOD) % 1;
    const last = spots.at(-1);

    return { spots, lengths, total, u, last, reach: starRadius(last.depth, frame) + (frame.big ? 8 : 4) };
}

function trailPoint({ spots, lengths }, distance) {
    const i = Math.max(
        1,
        lengths.findIndex((length) => length >= distance),
    );
    const from = spots[i - 1];
    const to = spots[i];
    const t = (distance - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);

    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, i };
}

function drawSpark(ctx, trail, big) {
    const { u, total, spots } = trail;

    if (u >= SPARK_SHARE || total <= 0) return;

    const head = (u / SPARK_SHARE) * total;
    const tail = trailPoint(trail, Math.max(0, head - (big ? 26 : 10)));
    const tip = trailPoint(trail, head);

    ctx.strokeStyle = rgba(NOVA_HOT, 0.9);
    ctx.lineWidth = big ? 2.6 : 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);

    for (let i = tail.i; i < tip.i; i++) ctx.lineTo(spots[i].x, spots[i].y);

    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    ctx.lineCap = 'butt';
    drawGlow(ctx, tip.x, tip.y, big ? 10 : 5, NOVA_CORE);
}

function drawLinks(ctx, model, stars, frame) {
    const { big, theme } = frame;

    ctx.strokeStyle = rgba(theme.text, 0.3);
    ctx.lineWidth = big ? 1.2 : 0.8;

    for (const items of model.links) {
        if (!items.some((entry) => isLit(frame, entry.pull))) continue;

        ctx.beginPath();
        items.forEach((entry, i) => {
            const point = stars[entry.j];

            if (i) ctx.lineTo(point.x, point.y);
            else ctx.moveTo(point.x, point.y);
        });
        ctx.stroke();
    }
}

function drawConstellations(ctx, model, stars, frame, hits) {
    const { big, theme, labels } = frame;

    for (const constellation of model.traits.cons?.items ?? []) {
        const trail = constellationTrail(constellation, stars, frame);
        const { spots, last, u } = trail;

        ctx.strokeStyle = rgba(NOVA, 0.4);
        ctx.lineWidth = big ? 1.6 : 1;
        ctx.beginPath();
        spots.forEach((point, i) => (i ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
        ctx.stroke();

        for (const point of spots) {
            ctx.strokeStyle = rgba(theme.text, 0.85);
            strokeCross(ctx, point.x, point.y, big ? 6 : 3);
            drawDisc(ctx, point.x, point.y, big ? 2.6 : 1.6, theme.text);
        }

        const swell = u < 0.58 || u > 0.9 ? 0 : u < 0.68 ? (u - 0.58) / 0.1 : (0.9 - u) / 0.22;

        drawGlow(ctx, last.x, last.y, trail.reach * (2 + swell), STAR_GLOW, swell);
        drawSpark(ctx, trail, big);

        if (!big) continue;

        hits.push({
            x: last.x,
            y: last.y,
            r: trail.reach + 6,
            key: `cons-${constellation.name}`,
            info: {
                title: `Constellation · ${constellation.name}`,
                text: `Reached ${fullCopyLabel(labels.symbol)} this year. Lines connect every copy pulled this year.`,
            },
        });
    }
}

const starRadius = (depth, { big, detail }) =>
    (big ? 10 * Math.min(1.5, 1 + (detail.scale - 1) * 0.12) : 4.2) * (1 + 0.18 * depth);

function drawStarGlow(ctx, { entry, x, y, r }, { time, ruleOf }) {
    const { pull } = entry;
    const rule = ruleOf?.(pull);
    const luck = rule?.hard && pull.pity ? 1 - pull.pity / rule.hard : 0.5;

    drawGlow(ctx, x, y, r * (2.4 + luck * 2.6), STAR_GLOW, 0.85 + 0.15 * Math.sin(time * 2 + entry.j));
}

function drawSpikes(ctx, x, y, length, width, alpha) {
    for (let i = 0; i < 4; i++) {
        const angle = (i * TAU) / 4;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const gradient = ctx.createLinearGradient(x, y, x + dx * length, y + dy * length);

        gradient.addColorStop(0, rgba(NOVA_HOT, alpha));
        gradient.addColorStop(1, rgba(NOVA_HOT, 0));
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(x - dy * width, y + dx * width);
        ctx.lineTo(x + dx * length, y + dy * length);
        ctx.lineTo(x + dy * width, y - dx * width);
        ctx.fill();
    }
}

const isLit = ({ hover, pinned }, pull) => hover === pull.id || Boolean(pinned?.has(pull.id));

function drawNova(ctx, { entry, x, y, r }, frame, offset) {
    const { big, time, still } = frame;
    const u = still ? NOVA_REST : (time / NOVA_PERIOD + offset) % 1;
    const dim = isLit(frame, entry.pull) ? NOVA_HOVER_DIM : 1;
    const flash = u < 0.05 ? u / 0.05 : Math.exp(-(u - 0.05) * 9);
    const heat = Math.max(0.35, flash);
    const grow = 1 - (1 - u) ** 3;

    drawGlow(ctx, x, y, r * (3 + 4.5 * flash), NOVA_GLOW, (0.5 + 0.5 * heat) * dim);
    drawGlow(ctx, x, y, r * (1.6 + 1.4 * flash), NOVA_CORE, heat * dim);

    ctx.strokeStyle = rgba(NOVA, (1 - u) ** 2 * 0.85 * dim);
    ctx.lineWidth = (big ? 2.6 : 1.2) * (1 - u) + 0.5;
    ctx.beginPath();
    ctx.arc(x, y, r + grow * (big ? 52 : 20), 0, TAU);
    ctx.stroke();

    drawSpikes(ctx, x, y, r * (1.5 + 2.6 * flash), big ? 1.8 : 1, heat * dim);
}

function drawStarFace(ctx, { entry, x, y, r }, frame, hits) {
    const { big, theme, image } = frame;
    const { pull } = entry;

    drawPortrait(ctx, x, y, r, pull, {
        icon: big ? image(entry) : null,
        theme,
        ring: kindColor(pull, theme),
        lit: isLit(frame, pull),
        halo: big ? 2 : 1,
        lineWidth: big ? 2.2 : 1.3,
        initial: big,
    });

    if (big) hits.push({ x, y, r: r + 4, entry, star: true, key: pull.id });
}

function drawStarLabel(ctx, { entry, x, y, r }, theme) {
    ctx.font = font(700, 12);
    ctx.fillStyle = theme.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${entry.pull.name} · pity ${entry.pull.pity}`, x + r + 8, y);
}

function drawSystem(ctx, stars, frame, hits) {
    const placed = stars.map((star) => ({ ...star, r: starRadius(star.depth, frame) }));
    const novas = placed.filter((star) => isNova(frame.model, star.entry.pull));

    for (const star of placed) drawStarGlow(ctx, star, frame);

    novas.forEach((star, i) => drawNova(ctx, star, frame, i / novas.length));

    for (const star of placed) drawStarFace(ctx, star, frame, hits);

    if (!frame.big) return;

    for (const star of placed) {
        if (isLit(frame, star.entry.pull)) drawStarLabel(ctx, star, frame.theme);
    }
}

function drawStars(ctx, model, points, stars, frame, hits) {
    const { big, theme } = frame;
    const pairOf = new Map();

    for (const pair of model.traits.binary?.items ?? []) {
        pairOf.set(pair[0].pull.id, pair);
        pairOf.set(pair[1].pull.id, pair);
    }

    const drawn = new Set();
    const ordered = model.tops
        .map((entry) => ({ entry, point: points[entry.j] }))
        .sort((a, b) => a.point.depth - b.point.depth);

    for (const { entry, point } of ordered) {
        if (drawn.has(entry.pull.id)) continue;

        const pair = pairOf.get(entry.pull.id);

        if (!pair) {
            drawSystem(ctx, [{ entry, x: point.x, y: point.y, depth: point.depth }], frame, hits);
            drawn.add(entry.pull.id);
            continue;
        }

        const [first, second] = pair;
        const s1 = stars[first.j];
        const s2 = stars[second.j];
        const mx = (s1.x + s2.x) / 2;
        const my = (s1.y + s2.y) / 2;
        const orbit = binaryOrbit(frame);

        ctx.strokeStyle = rgba(theme.kinds.won, 0.3);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(mx, my, orbit, orbit * 0.55, 0, 0, TAU);
        ctx.stroke();

        drawSystem(
            ctx,
            [
                { entry: first, x: s1.x, y: s1.y, depth: point.depth },
                { entry: second, x: s2.x, y: s2.y, depth: point.depth },
            ],
            frame,
            hits,
        );
        drawn.add(first.pull.id);
        drawn.add(second.pull.id);

        if (big) {
            const gap = second.k - first.k;

            hits.push({
                x: mx,
                y: my,
                r: orbit + 10,
                pri: true,
                key: `binary-${first.pull.id}`,
                info: {
                    title: 'Binary star',
                    text: `${first.pull.name} & ${second.pull.name}, only ${formatPulls(gap)} apart`,
                },
            });
        }
    }
}

function drawCometHead(ctx, entry, x, y, { theme, image }) {
    const r = 9;

    drawGlow(ctx, x, y, r * 2.6, COMET_GLOW);
    drawPortrait(ctx, x, y, r, entry.pull, { icon: image(entry), theme, ring: COMET, halo: 0 });
}

function drawComets(ctx, model, { width, height, time, big, theme, image }, hits) {
    const comets = model.traits.comet?.items ?? [];

    comets.forEach((entry, i) => {
        const period = 9;
        const phase = ((time + i * 4.5) % period) / period;

        if (big && phase > 0.55) return;

        const progress = big ? phase / 0.55 : 0.5 + ((i % 3) - 1) * 0.18;
        const x = -60 + progress * (width + 120);
        const y = height * (0.18 + 0.1 * (i % 5)) + Math.sin(progress * 3) * height * 0.05;
        const angle = Math.atan2((Math.cos(progress * 3) * height * 0.05 * 3) / (width + 120), 1);
        const length = big ? 150 : 60;
        const tailX = x - Math.cos(angle) * length;
        const tailY = y - Math.sin(angle) * length;
        const gradient = ctx.createLinearGradient(x, y, tailX, tailY);

        gradient.addColorStop(0, 'rgba(200, 230, 255, 0.95)');
        gradient.addColorStop(1, 'rgba(120, 180, 255, 0)');
        ctx.strokeStyle = gradient;
        ctx.lineWidth = big ? 3 : 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
        ctx.lineCap = 'butt';

        if (!big) {
            drawDisc(ctx, x, y, 2, COMET);
            return;
        }

        drawCometHead(ctx, entry, x, y, { theme, image });
        hits.push({
            x,
            y,
            r: 14,
            key: `comet-${entry.pull.id}`,
            info: { title: `Comet · ${entry.pull.name}`, text: `Pity ${entry.pull.pity}` },
        });
    });
}

export function drawGalaxy(surface, model, frame) {
    const { ctx, width, height, dpr } = surface;
    const { big, phi } = frame;
    const hits = [];

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const base = galaxyFrame(width, height, big);
    const camera = frame.camera ?? { scale: 1, ox: 0, oy: 0 };
    const cx = width / 2 + (base.cx - width / 2 - camera.ox) * camera.scale;
    const cy = height / 2 + (base.cy - height / 2 - camera.oy) * camera.scale;
    const R = base.R * camera.scale;
    const spacing = pullSpacing(model.count, R);
    const detail = {
        scale: camera.scale,
        spacing,
        mid: big ? iconLevel(MID_ICONS, camera.scale, spacing) : 0,
        low: big ? iconLevel(LOW_ICONS, camera.scale, spacing) : 0,
    };
    const palette = frame.theme.galaxy ?? galaxyPalette();
    const theme = {
        ...PALETTE,
        muted2: palette.dust,
        accent: palette.glow,
        mid: palette.mid,
        kinds: frame.theme.kinds,
        galaxy: palette,
    };
    const scene = { ...frame, theme, camera, model, width, height, cx, cy, R, detail };

    const points = model.geometry.map(({ theta, r }) => {
        const angle = theta + phi;
        const depth = Math.sin(angle);

        return { x: cx + Math.cos(angle) * r * R, y: cy + depth * r * R * TILT, depth };
    });

    drawBackground(ctx, model, scene);

    if (model.traits.aurora) drawAurora(ctx, scene);

    drawNebulae(ctx, model, scene, hits);
    drawCore(ctx, model, scene);
    drawArms(ctx, scene);
    drawSpiral(ctx, model, points, scene, hits);
    drawStorm(ctx, model, points, scene, hits);
    const stars = starPoints(model, points, scene);

    drawLinks(ctx, model, stars, scene);
    drawConstellations(ctx, model, stars, scene, hits);
    drawStars(ctx, model, points, stars, scene, hits);
    drawComets(ctx, model, scene, hits);

    return hits;
}

export function pickHit(hits, x, y) {
    let best = null;
    let score = Infinity;

    for (const hit of hits) {
        const distance = Math.hypot(hit.x - x, hit.y - y);

        if (distance >= hit.r) continue;

        const weighted = distance - (hit.pri ? 6 : 0) - (hit.star ? 8 : 0);

        if (weighted < score) {
            score = weighted;
            best = hit;
        }
    }

    return best;
}

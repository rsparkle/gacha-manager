export function labelFilter(count, limit) {
    const every = Math.ceil(count / limit);

    return (i) => i % every === 0 || i === count - 1;
}

const MAX_COLUMN = 12;

export const staggerDelay = (i, count) => i / Math.max(1, count - 1);

export function columnLayout(count, labelLimit, maxWidth = MAX_COLUMN) {
    const gaps = count - 1;
    const slot = gaps > 0 ? Math.min(94 / gaps, maxWidth) : Math.min(100, maxWidth);

    return {
        width: slot,
        x: (i) => (gaps === 0 ? 50 : 50 + (i - gaps / 2) * slot),
        delay: (i) => staggerDelay(i, count),
        showLabel: labelFilter(count, labelLimit),
    };
}

export function luckScale(values, top, height) {
    const low = Math.min(0, ...values);
    const high = Math.max(0, ...values);
    const pad = Math.max(high - low, 20) * 0.08;
    const from = low - pad;
    const to = high + pad;

    return { low: from, high: to, y: (value) => top + ((to - value) / (to - from)) * height };
}

export function niceStep(raw) {
    const power = 10 ** Math.floor(Math.log10(raw));

    return [1, 2, 5, 10].map((multiple) => multiple * power).find((size) => size >= raw);
}

export function valueTicks(max, y) {
    const step = Math.max(1, niceStep(max / 3));
    const ticks = [];

    for (let value = step; value <= max; value += step) ticks.push({ value, y: y(value) });

    return ticks;
}

export function spreadLabels(lines, gap) {
    const byHeight = [...lines].sort((a, b) => a.end.y - b.end.y);

    byHeight.forEach((line, i) => {
        if (i > 0) line.end.labelY = Math.max(line.end.y, byHeight[i - 1].end.labelY + gap);
    });

    return lines;
}

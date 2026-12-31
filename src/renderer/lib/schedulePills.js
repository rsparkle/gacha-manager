const RELEASE_SIZES = [
    { size: 'roomy', extraWidth: 35 },
    { size: 'tight', extraWidth: 31 },
    { size: 'plain', extraWidth: 14 },
    { size: 'compact', extraWidth: 10, allowVersion: true },
];

const COMPACT = RELEASE_SIZES.at(-1);

const PILL_GAP = 4;

export const EVENT_EXTRA_WIDTH = 32;

const releaseLabels = ({ title, shortTitle, source, version }, allowVersion) =>
    [title, shortTitle, source, allowVersion && version].filter(Boolean);

const lineCount = (widths, listWidth) => {
    let lines = 1;
    let used = 0;

    for (const width of widths) {
        if (used && used + PILL_GAP + width > listWidth) {
            lines++;
            used = width;
        } else {
            used += (used ? PILL_GAP : 0) + width;
        }
    }

    return lines;
};

export const fitEventLabels = (events, listWidth, measure) => {
    const full = events.map(({ title }) => title);
    const short = events.map(({ type, title, shortTitle }) => (type === 'livestream' && shortTitle) || title);
    const linesFor = (labels) =>
        lineCount(
            labels.map((label) => measure(label) + EVENT_EXTRA_WIDTH),
            listWidth,
        );

    return linesFor(short) < linesFor(full) ? short : full;
};

export const showsIcon = (size) => size === 'roomy' || size === 'tight';

export const fitReleasePills = (releases, pictureWidth, measure) => {
    const isFirst = (release) =>
        releases.find((other) => other.game === release.game && other.title === release.title) === release;

    const labelAt = (release, { extraWidth, allowVersion }) =>
        releaseLabels(release, allowVersion).find((label) => measure(label) + extraWidth <= pictureWidth) ?? null;

    const labelled = releases.filter((release) => isFirst(release) && labelAt(release, COMPACT));
    const fitted = RELEASE_SIZES.find((size) => labelled.every((release) => labelAt(release, size)));

    return {
        size: fitted.size,
        labels: releases.map((release) => (labelled.includes(release) ? labelAt(release, fitted) : null)),
    };
};

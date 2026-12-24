const RELEASE_SIZES = [
    { size: 'roomy', extraWidth: 39 },
    { size: 'tight', extraWidth: 31 },
    { size: 'plain', extraWidth: 14 },
    { size: 'compact', extraWidth: 10, allowVersion: true },
];

const COMPACT = RELEASE_SIZES.at(-1);

const releaseLabels = ({ title, shortTitle, source, version }, allowVersion) =>
    [title, shortTitle, source, allowVersion && version].filter(Boolean);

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

import { DAY, HOUR, MINUTE } from './serverTime.js';

export function slugify(name) {
    return name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
}

export function thumbnailPath(file) {
    const slash = file.lastIndexOf('/');

    return `${file.slice(0, slash + 1)}thumbs/${file.slice(slash + 1)}`;
}

export function formatCountdown(ms, estimated = false) {
    const days = Math.floor(ms / DAY);
    const hours = Math.floor((ms % DAY) / HOUR);
    const minutes = Math.floor((ms % HOUR) / MINUTE);

    if (estimated) return days > 0 ? `~${days}d` : '~<1d';
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes}m`;

    return `${minutes}m`;
}

export function formatDuration(ms) {
    const parts = [
        [Math.floor(ms / DAY), 'day'],
        [Math.floor((ms % DAY) / HOUR), 'hour'],
        [Math.floor((ms % HOUR) / MINUTE), 'minute'],
    ];

    return parts
        .filter(([amount]) => amount > 0)
        .map(([amount, unit]) => `${amount} ${unit}${amount === 1 ? '' : 's'}`)
        .join(' ');
}

export function formatTimeAgo(ms) {
    const units = [
        [DAY, 'day'],
        [HOUR, 'hour'],
        [MINUTE, 'minute'],
    ];

    for (const [size, unit] of units) {
        const amount = Math.floor(ms / size);

        if (amount > 0) return `${amount} ${unit}${amount === 1 ? '' : 's'} ago`;
    }

    return 'just now';
}

export function customGameAbbr(name) {
    const words = String(name ?? '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    if (words.length === 0) return '?';

    const abbr = words.length > 1 ? words.map((word) => word[0]).join('') : words[0].slice(0, 2);

    return abbr.slice(0, 3).toUpperCase();
}

export const accountName = (account) => account?.label || account?.uid || 'New Account';

export const gameLabel = (game) => game.displayName ?? game.name;

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const MAX_REMINDERS = 200;
export const MAX_AHEAD_MS = 15 * DAY;
export const MAX_BODY_BYTES = 8192;

const PUSH_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'];
const PUSH_HOST_SUFFIXES = ['.notify.windows.com', '.push.apple.com'];
const SUBSCRIPTION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isPushEndpoint(value) {
    if (typeof value !== 'string' || value.length > 2048) return false;

    let url;

    try {
        url = new URL(value);
    } catch {
        return false;
    }

    if (url.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') return false;

    return PUSH_HOSTS.includes(url.hostname) || PUSH_HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix));
}

export const isSubscriptionId = (value) => typeof value === 'string' && SUBSCRIPTION_ID.test(value);

export function parseFireTimes(value, now) {
    if (!Array.isArray(value) || value.length > MAX_REMINDERS || !value.every(Number.isSafeInteger)) return null;

    return [...new Set(value)].filter((time) => time > now && time <= now + MAX_AHEAD_MS).sort((a, b) => a - b);
}

export function diffFireTimes(current, next) {
    const currentSet = new Set(current);
    const nextSet = new Set(next);

    return {
        added: next.filter((time) => !currentSet.has(time)),
        removed: current.filter((time) => !nextSet.has(time)),
    };
}

export function isAllowedOrigin(origin, allowed) {
    if (!origin) return false;

    return allowed
        .split(',')
        .map((entry) => entry.trim())
        .some((entry) => {
            if (entry === origin) return true;
            if (!entry.startsWith('https://*.')) return false;

            return origin.startsWith('https://') && origin.endsWith(entry.slice('https://*'.length));
        });
}

export function chunk(items, size) {
    const chunks = [];

    for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));

    return chunks;
}

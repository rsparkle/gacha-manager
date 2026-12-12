import { ASSETS_BASE, GAME_CONFIG_PATH, GAME_TASKS_PATH, INDEPENDENT_EVENTS_PATH, STATUS_PATH } from './gameData.js';

export const CONFIG_URL = `${ASSETS_BASE}/${GAME_CONFIG_PATH}`;
export const TASKS_URL = `${ASSETS_BASE}/${GAME_TASKS_PATH}`;
export const INDEPENDENT_EVENTS_URL = `${ASSETS_BASE}/${INDEPENDENT_EVENTS_PATH}`;
export const STATUS_URL = `${ASSETS_BASE}/${STATUS_PATH}`;
export const WEB_ORIGIN = 'https://rsparkle.github.io';
export const RELEASES_URL = 'https://github.com/rsparkle/gacha-manager/releases/latest';
export const REPORT_URL =
    'https://script.google.com/macros/s/AKfycbwFgg5dGC6O2RB6Zef9LRSdF-IKkTPYTzPi2h9gTG3SXIq1X2u7GFV18qQayMv9nGEf/exec';
export const USAGE_URL =
    'https://script.google.com/macros/s/AKfycbwZnYhHRTL8z0Ea7MOwBpH6X_U4KBiHKTTqQ5lEm2aL-GcemtK11JIBisT3cAF_y8zC/exec';
export const PUSH_URL = 'https://gacha-manager-push.rsparkle.workers.dev';
export const VAPID_PUBLIC_KEY =
    'BDFOsUBi3hnyiedp4i1hRpmJG0dk9-DWTQszGghmGUnhpzQSwLgki6fmn0ZOZlLhuEAL6RKYQ0ht3bAzPUEnP8A';
export const REPORT_ORIGINS = ['https://script.google.com', 'https://script.googleusercontent.com'];

export const MISSING_ASSET_RETRY_MS = 6 * 60 * 60 * 1000;
export const NETWORK_RETRY_MS = 60 * 1000;
export const GAME_DATA_REFRESH_MS = 6 * 60 * 60 * 1000;
export const FOCUS_REFRESH_MS = 15 * 60 * 1000;

export function encodePath(relativePath) {
    return relativePath.split('/').map(encodeURIComponent).join('/');
}

export function assetUrl(relativePath) {
    return `${ASSETS_BASE}/${encodePath(relativePath)}`;
}

export async function fetchWithTimeout(url, ms, read, init = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), ms);

    try {
        return await read(await fetch(url, { ...init, signal: controller.signal }));
    } finally {
        clearTimeout(timeout);
    }
}

export function fetchJson(url) {
    return fetchWithTimeout(url, 5000, (response) => {
        if (!response.ok) {
            throw new Error(`Request failed with status ${response.status}`);
        }

        return response.json();
    });
}

export function createConditionalFetch() {
    const cache = new Map();

    return (url) => {
        const cached = cache.get(url);

        return fetchWithTimeout(
            url,
            5000,
            async (response) => {
                if (response.status === 304 && cached) return cached.data;

                if (!response.ok) {
                    throw new Error(`Request failed with status ${response.status}`);
                }

                const data = await response.json();
                const etag = response.headers.get('etag');

                if (etag) cache.set(url, { etag, data });
                else cache.delete(url);

                return data;
            },
            cached ? { headers: { 'If-None-Match': cached.etag } } : {},
        );
    };
}

export function postUsage(body) {
    return fetchWithTimeout(USAGE_URL, 10000, (response) => (response.ok ? response.json() : null), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(body),
    });
}

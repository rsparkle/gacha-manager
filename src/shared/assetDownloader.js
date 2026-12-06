import { MISSING_ASSET_RETRY_MS, NETWORK_RETRY_MS, assetUrl, fetchWithTimeout } from './remote.js';

export const MAX_ASSET_DOWNLOADS = 6;

const MIN_RETRY_MS = 1000;

function retryDelay(response) {
    if (response.status === 404) return MISSING_ASSET_RETRY_MS;

    const header = response.headers.get('Retry-After');

    if (!header) return NETWORK_RETRY_MS;

    const seconds = Number(header);
    const delay = Number.isNaN(seconds) ? Date.parse(header) - Date.now() : seconds * 1000;

    if (Number.isNaN(delay)) return NETWORK_RETRY_MS;

    return Math.min(Math.max(delay, MIN_RETRY_MS), MISSING_ASSET_RETRY_MS);
}

export function createAssetDownloader() {
    const retryAt = new Map();
    const waiting = [];
    let active = 0;
    let pausedUntil = 0;
    let failures = 0;

    async function acquire() {
        if (active < MAX_ASSET_DOWNLOADS) {
            active++;
            return;
        }

        await new Promise((resolve) => waiting.push(resolve));
    }

    function release() {
        const next = waiting.shift();

        if (next) next();
        else active--;
    }

    function pause(delay) {
        pausedUntil = Math.max(pausedUntil, Date.now() + delay);
    }

    async function request(file, read) {
        if (Date.now() < pausedUntil) return null;

        try {
            return await fetchWithTimeout(assetUrl(file), 10000, async (response) => {
                failures = 0;

                if (response.ok) {
                    const result = await read(response);

                    retryAt.delete(file);

                    return result;
                }

                const delay = retryDelay(response);

                retryAt.set(file, Date.now() + delay);

                if (response.status === 429) pause(delay);

                return null;
            });
        } catch {
            retryAt.set(file, Date.now() + NETWORK_RETRY_MS);

            if (++failures >= MAX_ASSET_DOWNLOADS) pause(NETWORK_RETRY_MS);

            return null;
        }
    }

    return async function download(file, read) {
        if (Date.now() < Math.max(pausedUntil, retryAt.get(file) ?? 0)) return null;

        await acquire();

        try {
            return await request(file, read);
        } finally {
            release();
        }
    };
}

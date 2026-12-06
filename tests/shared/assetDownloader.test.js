import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_ASSET_DOWNLOADS, createAssetDownloader } from '../../src/shared/assetDownloader.js';
import { MISSING_ASSET_RETRY_MS, NETWORK_RETRY_MS } from '../../src/shared/remote.js';

const read = async (response) => response.text();
const files = (count) => Array.from({ length: count }, (_, i) => `icons/${i}.webp`);
const respond = (status, headers = {}) => new Response('image', { status, headers });
const advance = (ms) => vi.setSystemTime(Date.now() + ms);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
let download;

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-25T12:00:00Z'));
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => respond(200)),
    );
    download = createAssetDownloader();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('asset downloader', () => {
    it('limits simultaneous downloads and finishes all of them', async () => {
        const open = [];
        let active = 0;
        let highest = 0;

        fetch.mockImplementation(() => {
            highest = Math.max(highest, ++active);

            return new Promise((resolve) =>
                open.push(() => {
                    active--;
                    resolve(respond(200));
                }),
            );
        });

        const results = Promise.all(files(20).map((file) => download(file, read)));

        await settle();

        while (open.length) {
            open.shift()();
            await settle();
        }

        expect(await results).toEqual(Array(20).fill('image'));
        expect(highest).toBe(MAX_ASSET_DOWNLOADS);
    });

    it('frees the slot when a download fails', async () => {
        fetch.mockRejectedValueOnce(new TypeError('offline'));

        await download('broken.webp', read);

        const results = await Promise.all(files(MAX_ASSET_DOWNLOADS + 1).map((file) => download(file, read)));

        expect(results.every((result) => result === 'image')).toBe(true);
    });

    it('waits hours after a 404 without blocking other files', async () => {
        fetch.mockResolvedValueOnce(respond(404));

        expect(await download('a.webp', read)).toBeNull();
        expect(await download('b.webp', read)).toBe('image');

        advance(MISSING_ASSET_RETRY_MS - 1);
        expect(await download('a.webp', read)).toBeNull();

        advance(1);
        expect(await download('a.webp', read)).toBe('image');
    });

    it.each([[403], [500], [503]])('retries a %i after a minute without blocking other files', async (status) => {
        fetch.mockResolvedValueOnce(respond(status));

        expect(await download('a.webp', read)).toBeNull();
        expect(await download('b.webp', read)).toBe('image');

        advance(NETWORK_RETRY_MS - 1);
        expect(await download('a.webp', read)).toBeNull();

        advance(1);
        expect(await download('a.webp', read)).toBe('image');
    });

    it.each([
        ['no header', {}, NETWORK_RETRY_MS],
        ['seconds', { 'Retry-After': '120' }, 120000],
        ['a date', { 'Retry-After': 'Wed, 25 Nov 2026 12:05:00 GMT' }, 300000],
        ['a past date', { 'Retry-After': 'Wed, 25 Nov 2026 11:00:00 GMT' }, 1000],
        ['an invalid value', { 'Retry-After': 'soon' }, NETWORK_RETRY_MS],
        ['a huge value', { 'Retry-After': '999999999' }, MISSING_ASSET_RETRY_MS],
    ])('a 429 with %s pauses every download', async (_, headers, delay) => {
        fetch.mockResolvedValueOnce(respond(429, headers));

        expect(await download('a.webp', read)).toBeNull();

        advance(delay - 1);
        expect(await download('a.webp', read)).toBeNull();
        expect(await download('b.webp', read)).toBeNull();
        expect(fetch).toHaveBeenCalledTimes(1);

        advance(1);
        expect(await download('a.webp', read)).toBe('image');
        expect(await download('b.webp', read)).toBe('image');
    });

    it('a 429 stops the downloads still in line', async () => {
        fetch.mockImplementation(async () => respond(429));

        const results = await Promise.all(files(50).map((file) => download(file, read)));

        expect(results.every((result) => result === null)).toBe(true);
        expect(fetch.mock.calls.length).toBeLessThanOrEqual(MAX_ASSET_DOWNLOADS);
    });

    it('stops the line while offline and recovers', async () => {
        fetch.mockImplementation(async () => {
            throw new TypeError('offline');
        });

        await Promise.all(files(50).map((file) => download(file, read)));

        expect(fetch.mock.calls.length).toBeLessThan(MAX_ASSET_DOWNLOADS * 2);

        fetch.mockImplementation(async () => respond(200));
        advance(NETWORK_RETRY_MS);

        const results = await Promise.all(files(50).map((file) => download(file, read)));

        expect(results).toEqual(Array(50).fill('image'));
    });

    it('retries after a minute when saving fails', async () => {
        const save = vi.fn().mockRejectedValueOnce(new Error('disk full')).mockResolvedValue(true);

        expect(await download('a.webp', save)).toBeNull();
        expect(await download('a.webp', save)).toBeNull();
        expect(save).toHaveBeenCalledTimes(1);

        advance(NETWORK_RETRY_MS);
        expect(await download('a.webp', save)).toBe(true);
    });
});

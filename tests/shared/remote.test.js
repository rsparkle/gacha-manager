import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createConditionalFetch } from '../../src/shared/remote.js';

const URL = 'https://example.com/data.json';

function respond({ status = 200, body, etag } = {}) {
    return {
        status,
        ok: status >= 200 && status < 300,
        headers: new Headers(etag ? { etag } : {}),
        json: async () => body,
    };
}

beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
});

describe('createConditionalFetch', () => {
    it('sends the stored etag and reuses the data on 304', async () => {
        const fetchJson = createConditionalFetch();
        fetch.mockResolvedValueOnce(respond({ body: { a: 1 }, etag: '"v1"' }));
        fetch.mockResolvedValueOnce(respond({ status: 304 }));

        expect(await fetchJson(URL)).toEqual({ a: 1 });
        expect(await fetchJson(URL)).toEqual({ a: 1 });
        expect(fetch.mock.calls[0][1].headers).toBeUndefined();
        expect(fetch.mock.calls[1][1].headers).toEqual({ 'If-None-Match': '"v1"' });
    });

    it('replaces the data when the file changed', async () => {
        const fetchJson = createConditionalFetch();
        fetch.mockResolvedValueOnce(respond({ body: { a: 1 }, etag: '"v1"' }));
        fetch.mockResolvedValueOnce(respond({ body: { a: 2 }, etag: '"v2"' }));
        fetch.mockResolvedValueOnce(respond({ status: 304 }));

        await fetchJson(URL);

        expect(await fetchJson(URL)).toEqual({ a: 2 });
        expect(await fetchJson(URL)).toEqual({ a: 2 });
        expect(fetch.mock.calls[2][1].headers).toEqual({ 'If-None-Match': '"v2"' });
    });

    it('sends no etag when the server gave none', async () => {
        const fetchJson = createConditionalFetch();
        fetch.mockResolvedValue(respond({ body: { a: 1 } }));

        await fetchJson(URL);
        await fetchJson(URL);

        expect(fetch.mock.calls[1][1].headers).toBeUndefined();
    });

    it('throws on a failed request', async () => {
        const fetchJson = createConditionalFetch();
        fetch.mockResolvedValueOnce(respond({ status: 500 }));

        await expect(fetchJson(URL)).rejects.toThrow('Request failed with status 500');
    });
});

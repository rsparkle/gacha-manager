import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ accounts: new Map(), requests: [], requestTimes: [] }));

vi.mock('electron', () => ({
    net: {
        fetch: vi.fn(async (url) => {
            const params = new URL(url).searchParams;
            const account = state.accounts.get(params.get('authkey'));
            const key = `${params.get('gacha_type')}:${params.get('end_id')}`;

            state.requests.push(`${params.get('authkey')}|${key}|${params.get('size')}`);
            state.requestTimes.push(Date.now());

            if (!account) return { ok: true, json: async () => ({ retcode: -101 }) };

            const list = (account.pages.get(key) ?? []).slice(0, Number(params.get('size')));

            return { ok: true, json: async () => ({ retcode: 0, data: { list } }) };
        }),
    },
}));

const { fetchGachaLog, pickGachaLogUrl, toUigfEntry, uniqueGachaLogUrls } =
    await import('../../src/main/pullSources/hoyo.js');

const urlFor = (authkey, extra = '') =>
    `https://example.com/gacha_info/api/getGachaLog?authkey=${authkey}&lang=en${extra}`;

const adapter = {
    uigfKey: 'hkrpg',
    banners: [
        { id: 'character', label: 'Character Event', gachaType: '11' },
        { id: 'lightCone', label: 'Light Cone Event', gachaType: '12' },
    ],
};

const pull = (id, uid = '800000001', gachaType = '11') => ({
    id: String(id),
    uid,
    name: 'March 7th',
    item_type: 'Character',
    rank_type: '4',
    time: '2026-01-01 00:00:00',
    gacha_type: gachaType,
});

const page = (from, size = 20, uid) => Array.from({ length: size }, (_, index) => pull(from - index, uid));

async function settle(promise) {
    await vi.runAllTimersAsync();

    return promise;
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-11T00:00:00Z'));
    state.accounts = new Map([
        [
            'main',
            {
                pages: new Map([
                    ['11:0', page(100)],
                    ['11:81', page(80)],
                    ['11:61', page(60, 5)],
                ]),
            },
        ],
    ]);
    state.requests = [];
    state.requestTimes = [];
});

afterEach(() => {
    vi.useRealTimers();
});

describe('fetchGachaLog', () => {
    const run = (knownIds) => settle(fetchGachaLog(urlFor('main'), adapter, () => {}, knownIds));
    const pageRequests = () => state.requests.map((r) => r.split('|')[1]);

    it('fetches every page of every banner when nothing is stored', async () => {
        const { pulls } = await run(new Set());

        expect(pulls).toHaveLength(45);
        expect(pageRequests()).toEqual(['11:0', '11:81', '11:61', '12:0']);
    });

    it('keeps only the pulls newer than the first stored id', async () => {
        const { pulls } = await run(new Set(['70', '69', '68']));

        expect(pulls.map((p) => p.id)).toEqual([...page(100), ...page(80, 10)].map((p) => p.id));
        expect(pageRequests()).toEqual(['11:0', '11:81', '12:0']);
    });

    it('stops after one request per banner when the newest pull is stored', async () => {
        const { pulls } = await run(new Set(['100']));

        expect(pulls).toEqual([]);
        expect(pageRequests()).toEqual(['11:0', '12:0']);
    });

    it('spaces every request, including the first one of the next banner', async () => {
        await run(new Set());

        const gaps = state.requestTimes.slice(1).map((time, index) => time - state.requestTimes[index]);

        expect(gaps.every((gap) => gap >= 500)).toBe(true);
    });
});

describe('uniqueGachaLogUrls', () => {
    it('keeps one url per authkey, last in the file first', () => {
        const text = [urlFor('old'), urlFor('main'), urlFor('old', '&page=2'), 'junk'].join('\0');

        expect(uniqueGachaLogUrls(text)).toEqual([urlFor('old', '&page=2'), urlFor('main')]);
    });

    it('returns nothing without history urls', () => {
        expect(uniqueGachaLogUrls('nothing here')).toEqual([]);
    });
});

describe('pickGachaLogUrl', () => {
    beforeEach(() => {
        state.accounts.set('alt', { pages: new Map([['11:0', page(500, 20, '800000002')]]) });
        state.accounts.set('noCharacterPulls', { pages: new Map([['12:0', [pull(900, '800000003', '12')]]]) });
    });

    const pick = (urls, uid) => settle(pickGachaLogUrl(urls, adapter, uid));

    it('uses the only url without checking it', async () => {
        expect(await pick([urlFor('alt')], '800000001')).toBe(urlFor('alt'));
        expect(state.requests).toEqual([]);
    });

    it('picks the url that belongs to the account', async () => {
        expect(await pick([urlFor('alt'), urlFor('main')], '800000001')).toBe(urlFor('main'));
        expect(state.requests.every((r) => r.endsWith('|1'))).toBe(true);
    });

    it('skips expired urls', async () => {
        expect(await pick([urlFor('expired'), urlFor('main')], '800000001')).toBe(urlFor('main'));
    });

    it('checks other banners when the first one is empty', async () => {
        expect(await pick([urlFor('main'), urlFor('noCharacterPulls')], '800000003')).toBe(urlFor('noCharacterPulls'));
    });

    it('falls back to the first working url when none match', async () => {
        expect(await pick([urlFor('expired'), urlFor('alt'), urlFor('main')], '')).toBe(urlFor('alt'));
    });

    it('reports an expired link when every url is expired', async () => {
        const result = expect(
            pickGachaLogUrl([urlFor('expired'), urlFor('gone')], adapter, '800000001'),
        ).rejects.toThrow('authkey_expired');

        await vi.runAllTimersAsync();
        await result;
    });
});

describe('toUigfEntry', () => {
    it('returns an empty list with the requested uid when nothing is new', () => {
        const entry = toUigfEntry(adapter, { pulls: [], timeZone: 8 }, { uid: '800000001', knownIds: new Set(['1']) });

        expect(entry).toEqual({ uid: '800000001', timezone: 8, lang: 'en-us', list: [] });
    });

    it('throws when there is no history at all', () => {
        expect(() => toUigfEntry(adapter, { pulls: [], timeZone: 8 }, { uid: null, knownIds: new Set() })).toThrow(
            'no_pulls_found',
        );
    });

    it('takes the uid from the fetched pulls', () => {
        const entry = toUigfEntry(
            adapter,
            { pulls: [{ ...pull(5), bannerId: 'character' }], timeZone: 8 },
            { uid: 'other', knownIds: new Set() },
        );

        expect(entry.uid).toBe('800000001');
        expect(entry.list[0]).toMatchObject({ id: '5', name: 'March 7th', gacha_type: '11', count: '1' });
    });
});

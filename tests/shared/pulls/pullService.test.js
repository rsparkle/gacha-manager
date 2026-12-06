import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPullService } from '../../../src/shared/pulls/pullService.js';

const GAME = 'Honkai: Star Rail';

let files;
let service;

const record = (id, time = '2026-01-01 00:00:00') => ({
    id: String(id),
    gacha_type: '11',
    name: `Pull ${id}`,
    time,
});

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-11T12:00:00Z'));

    files = {};
    service = createPullService({
        storage: { read: (name) => files[name] ?? null, write: (name, data) => (files[name] = data) },
        appVersion: '1.0.0',
        getAbbr: () => 'HSR',
    });
});

afterEach(() => {
    vi.useRealTimers();
});

describe('savePulls', () => {
    it('writes a UIGF file per account', () => {
        const result = service.savePulls({ gameName: GAME, entry: { uid: 800000001, timezone: 8, list: [record(1)] } });

        expect(result).toEqual({ uid: '800000001', added: 1, total: 1 });
        expect(files['HSR_800000001.json']).toEqual({
            info: {
                export_timestamp: Date.UTC(2026, 10, 11, 12) / 1000,
                export_app: 'Gacha Manager',
                export_app_version: '1.0.0',
                version: 'v4.2',
            },
            hkrpg: [{ uid: '800000001', timezone: 8, lang: 'en-us', list: [record(1)] }],
        });
    });

    it('merges with stored pulls and keeps the stored timezone', () => {
        service.savePulls({ gameName: GAME, entry: { uid: '1', timezone: 8, list: [record(1)] } });

        const result = service.savePulls({
            gameName: GAME,
            entry: { uid: '1', list: [record(1), record(2, '2026-01-02 00:00:00')] },
        });

        expect(result).toEqual({ uid: '1', added: 1, total: 2 });
        expect(service.getPulls({ gameName: GAME, uid: '1' })).toMatchObject({ timezone: 8 });
    });

    it('accepts an empty list', () => {
        service.savePulls({ gameName: GAME, entry: { uid: '1', list: [record(1)] } });

        expect(service.savePulls({ gameName: GAME, entry: { uid: '1', list: [] } })).toEqual({
            uid: '1',
            added: 0,
            total: 1,
        });
    });

    it('rejects games without an adapter', () => {
        expect(() => service.savePulls({ gameName: 'Infinity Nikki', entry: { uid: '1', list: [] } })).toThrow(
            'unsupported_game',
        );
    });
});

describe('getPulls', () => {
    it('returns the entry with the import time', () => {
        service.savePulls({ gameName: GAME, entry: { uid: '1', list: [record(1)] } });

        expect(service.getPulls({ gameName: GAME, uid: '1' })).toMatchObject({
            uid: '1',
            list: [record(1)],
            importedAt: Date.UTC(2026, 10, 11, 12),
        });
    });

    it('returns null without a uid or stored pulls', () => {
        expect(service.getPulls({ gameName: GAME, uid: '' })).toBeNull();
        expect(service.getPulls({ gameName: GAME, uid: '2' })).toBeNull();
    });
});

describe('exportPulls', () => {
    it('returns the stored file', () => {
        service.savePulls({ gameName: GAME, entry: { uid: '1', list: [record(1)] } });

        const file = service.exportPulls({ gameName: GAME, uid: '1' });

        expect(file.fileName).toBe('HSR_1.json');
        expect(JSON.parse(file.text)).toEqual(files['HSR_1.json']);
    });

    it('returns null when there is nothing to export', () => {
        expect(service.exportPulls({ gameName: GAME, uid: '1' })).toBeNull();
        expect(service.exportPulls({ gameName: GAME, uid: null })).toBeNull();
    });
});

describe('storage reads', () => {
    it('reads each file from storage once', () => {
        const read = vi.fn(() => null);
        const cached = createPullService({
            storage: { read, write: vi.fn() },
            appVersion: '1.0.0',
            getAbbr: () => 'HSR',
        });

        cached.getPulls({ gameName: GAME, uid: '1' });
        cached.getPulls({ gameName: GAME, uid: '1' });
        cached.savePulls({ gameName: GAME, entry: { uid: '1', list: [record(1)] } });

        expect(read).toHaveBeenCalledTimes(1);
        expect(cached.getPulls({ gameName: GAME, uid: '1' }).list).toEqual([record(1)]);
    });
});

describe('fetchPulls', () => {
    const create = (sources) =>
        createPullService({
            storage: { read: (name) => files[name] ?? null, write: (name, data) => (files[name] = data) },
            appVersion: '1.0.0',
            getAbbr: () => 'HSR',
            sources,
        });

    const sourceFor = (owner) => ({
        findLink: vi.fn(async () => ({ url: 'link', owner })),
        fetchPulls: vi.fn(async () => ({ uid: owner, list: [] })),
    });

    it('passes the stored ids to the source', async () => {
        const hoyo = sourceFor('1');
        const fetching = create({ hoyo });
        const onProgress = vi.fn();

        fetching.savePulls({ gameName: GAME, entry: { uid: '1', list: [record(1), record(2)] } });
        await fetching.fetchPulls({ gameName: GAME, uid: '1' }, onProgress);

        const [adapter, { url, uid, knownIds }, progress] = hoyo.fetchPulls.mock.calls[0];

        expect(adapter.uigfKey).toBe('hkrpg');
        expect(url).toBe('link');
        expect(uid).toBe('1');
        expect([...knownIds]).toEqual(['1', '2']);
        expect(progress).toBe(onProgress);
    });

    it("stops at the link owner's stored pulls, not the open account's", async () => {
        const hoyo = sourceFor('2');
        const fetching = create({ hoyo });

        fetching.savePulls({ gameName: GAME, entry: { uid: '1', list: [record(1)] } });
        fetching.savePulls({ gameName: GAME, entry: { uid: '2', list: [record(5)] } });
        await fetching.fetchPulls({ gameName: GAME, uid: '1' });

        const [, { uid, knownIds }] = hoyo.fetchPulls.mock.calls[0];

        expect(uid).toBe('2');
        expect([...knownIds]).toEqual(['5']);
    });

    it('reuses the link found by findPullsOwner', async () => {
        const hoyo = sourceFor('2');
        const fetching = create({ hoyo });

        expect(await fetching.findPullsOwner({ gameName: GAME, uid: '1' })).toBe('2');
        await fetching.fetchPulls({ gameName: GAME, uid: '2' });

        expect(hoyo.findLink).toHaveBeenCalledTimes(1);
    });

    it('is desktop only without sources', () => {
        expect(() => service.fetchPulls({ gameName: GAME, uid: '1' })).toThrow('cache_desktop_only');
    });

    it('rejects games without a source', () => {
        expect(() => create({ hoyo: {} }).fetchPulls({ gameName: 'Neverness To Everness', uid: '1' })).toThrow(
            'unsupported_game',
        );
    });
});

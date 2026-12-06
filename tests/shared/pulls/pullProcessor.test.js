import { describe, expect, it } from 'vitest';
import {
    mergeRecords,
    parseUigfData,
    pullsFileName,
    nameKey,
    unixFromTime,
} from '../../../src/shared/pulls/pullProcessor.js';

const record = (id, overrides = {}) => ({
    id: String(id),
    gacha_type: '301',
    name: 'Thrilling Tales of Dragon Slayers',
    time: '2026-01-01 00:00:00',
    ...overrides,
});

describe('unixFromTime', () => {
    it('reads the time as UTC by default', () => {
        expect(unixFromTime('2026-01-01 00:00:00')).toBe(Date.UTC(2026, 0, 1) / 1000);
    });

    it('applies the timezone offset', () => {
        expect(unixFromTime('2026-01-01 08:00:00', 8)).toBe(Date.UTC(2026, 0, 1) / 1000);
    });
});

describe('nameKey', () => {
    it.each([
        ["Amos' Bow", 'amosbow'],
        ['Amos’ Bow', 'amosbow'],
        ['"Real Music"', 'realmusic'],
        ['Primordial Jade Winged-Spear', 'primordialjadewingedspear'],
        [undefined, ''],
    ])('%s -> %s', (name, key) => {
        expect(nameKey(name)).toBe(key);
    });
});

describe('mergeRecords', () => {
    it('skips records whose id is already stored', () => {
        const merged = mergeRecords([record(1)], [record(1), record(2, { time: '2026-01-02 00:00:00' })]);

        expect(merged.map((r) => r.id)).toEqual(['1', '2']);
    });

    it('skips records with a matching pool, time and name even when ids differ', () => {
        const merged = mergeRecords([record(1)], [record(99)]);

        expect(merged.map((r) => r.id)).toEqual(['1']);
    });

    it('keeps extra copies of the same pull beyond what is stored', () => {
        const merged = mergeRecords([record(1)], [record(98), record(99)]);

        expect(merged.map((r) => r.id)).toEqual(['1', '99']);
    });

    it('uses poolOf to compare pools', () => {
        const poolOf = (r) => r.uigf_gacha_type ?? r.gacha_type;
        const existing = [record(1, { gacha_type: '400', uigf_gacha_type: '301' })];

        expect(mergeRecords(existing, [record(2)], poolOf)).toHaveLength(1);
        expect(mergeRecords(existing, [record(2)])).toHaveLength(2);
    });

    it('sorts by time, then by id', () => {
        const merged = mergeRecords(
            [record(3, { time: '2026-01-02 00:00:00' })],
            [record(2, { name: 'A' }), record(1, { name: 'B' })],
        );

        expect(merged.map((r) => r.id)).toEqual(['1', '2', '3']);
    });
});

describe('parseUigfData', () => {
    const adapter = { uigfKey: 'hkrpg', source: 'hoyo' };
    const file = (version, entries) => ({ info: { version }, hkrpg: entries });

    it('picks the entry for the preferred uid', () => {
        const data = file('v4.0', [
            { uid: 1, list: [record(1)] },
            { uid: 2, timezone: 8, list: [record(2)] },
        ]);

        expect(parseUigfData(adapter, data, '2')).toEqual({ uid: '2', timezone: 8, lang: 'en-us', list: [record(2)] });
    });

    it('falls back to the first entry', () => {
        expect(parseUigfData(adapter, file('v4.2', [{ uid: 1, list: [record(1)] }]), '9').uid).toBe('1');
    });

    it('rejects other versions', () => {
        expect(() => parseUigfData(adapter, file('v3.0', []), '1')).toThrow('unsupported_uigf_version');
    });

    it('rejects unknown files for games without UIGF', () => {
        expect(() => parseUigfData({ uigfKey: 'nte' }, { records: [] }, '1')).toThrow('unsupported_file');
    });

    it('rejects files without pulls for the game', () => {
        expect(() => parseUigfData(adapter, { info: { version: 'v4.0' }, hk4e: [] }, '1')).toThrow('no_pulls_found');
    });
});

describe('pullsFileName', () => {
    it('keeps names filesystem safe', () => {
        expect(pullsFileName('HSR', '800000001')).toBe('HSR_800000001.json');
        expect(pullsFileName('a/b c', '1:2')).toBe('a-b-c_1-2.json');
    });
});

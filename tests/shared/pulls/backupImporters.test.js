import LZString from 'lz-string';
import { describe, expect, it } from 'vitest';
import starRailStation from '../../../src/shared/pulls/importers/starRailStation.js';
import rngMoe from '../../../src/shared/pulls/importers/rngMoe.js';
import { PULL_ADAPTERS } from '../../../src/shared/pulls/index.js';
import { timeFromUnix, unixFromTime } from '../../../src/shared/pulls/pullProcessor.js';
import { readPullsFiles } from '../../../src/renderer/lib/pullsFile.js';

const starRail = PULL_ADAPTERS['Honkai: Star Rail'];
const zenless = PULL_ADAPTERS['Zenless Zone Zero'];

const STAR_RAIL_SERVERS = {
    America: { uid_prefix: ['6'], utc_offset: -5 },
    Europe: { uid_prefix: ['7'], utc_offset: 1 },
    Asia: { uid_prefix: ['8'], utc_offset: 8 },
};

const ZENLESS_SERVERS = {
    America: { uid_prefix: ['10'], utc_offset: -5 },
    Europe: { uid_prefix: ['15'], utc_offset: 1 },
    Asia: { uid_prefix: ['13'], utc_offset: 8 },
};

const MS = Date.UTC(2025, 11, 17, 3, 44, 20);

const srsPull = (uid, overrides = {}) => ({
    uid,
    itemId: 1321,
    timestamp: MS,
    gachaType: 11,
    gachaId: 2099,
    rarity: 5,
    manual: false,
    ...overrides,
});

const srsBackup = (stores) => ({
    version: 2,
    profiles: { 1: { id: 'a', name: 'Default', key: '1' }, 3: { id: 'b', name: 'Alt', key: '3' } },
    data: { stores: { ...stores, profileDataNew: { curAccountId: 1 } } },
});

const SRS = srsBackup({
    '1_warp-v2': {
        types: {},
        items_11: [srsPull('1765941000002091093')],
        items_1: [srsPull('1742825400000032593', { gachaType: 1, rarity: 3 })],
    },
    '3_warp-v2': { types: {}, items_11: [srsPull('1762312200002494194')], items_21: [] },
});

const rngPull = (uid, overrides = {}) => ({
    uid,
    id: 1121,
    timestamp: MS,
    rarity: 4,
    gacha: 2001001,
    gachaType: 2001,
    manual: false,
    ...overrides,
});

const rngProfile = (id, bindUid, pulls) => ({
    id,
    bindUid,
    stores: { 0: { items: { 2001: pulls } } },
});

const RNG = {
    version: 1,
    game: 'zzz',
    data: {
        curProfileId: 2,
        profiles: {
            1: rngProfile(1, 1000008521, [
                rngPull('1720062000000029421'),
                rngPull('1720062000000029521', { gachaType: 9001 }),
            ]),
            2: rngProfile(2, 1503238463, [rngPull('1722114000000203963')]),
            3: rngProfile(3, 1300000001, []),
        },
    },
};

describe('timeFromUnix', () => {
    it('formats in the server timezone', () => {
        expect(timeFromUnix(MS)).toBe('2025-12-17 03:44:20');
        expect(timeFromUnix(MS, 8)).toBe('2025-12-17 11:44:20');
        expect(timeFromUnix(MS, -5)).toBe('2025-12-16 22:44:20');
    });

    it('round trips with unixFromTime', () => {
        expect(unixFromTime(timeFromUnix(MS, -5), -5) * 1000).toBe(MS);
    });
});

describe('starRailStation', () => {
    const encoded = `srs${LZString.compressToUTF16(JSON.stringify(SRS))}`;

    it('decodes its own files only', () => {
        expect(starRailStation.decode(encoded)).toEqual(SRS);
        expect(starRailStation.decode('{"a":1}')).toBeNull();
        expect(() => starRailStation.decode('srs-not-compressed')).toThrow('invalid_file');
    });

    it('detects backups with warp stores', () => {
        expect(starRailStation.detect(SRS)).toBe(true);
        expect(starRailStation.detect({ data: { stores: { profileDataNew: {} } } })).toBe(false);
        expect(starRailStation.detect(RNG)).toBe(false);
    });

    it('picks the profile whose pull ids end like the uid', () => {
        const entry = starRailStation.read(SRS, { adapter: starRail, uid: '700000094', servers: STAR_RAIL_SERVERS });

        expect(entry).toEqual({
            uid: '700000094',
            timezone: 1,
            lang: 'en-us',
            list: [
                {
                    id: '1762312200002494194',
                    item_id: '1321',
                    name: '',
                    item_type: '',
                    rank_type: '5',
                    count: '1',
                    time: '2025-12-17 04:44:20',
                    gacha_type: '11',
                    gacha_id: '2099',
                },
            ],
        });
    });

    it('reads every banner of the profile', () => {
        const { list } = starRailStation.read(SRS, { adapter: starRail, uid: '800000093', servers: STAR_RAIL_SERVERS });

        expect(list.map((r) => [r.id, r.gacha_type])).toEqual([
            ['1765941000002091093', '11'],
            ['1742825400000032593', '1'],
        ]);
    });

    it('needs the account uid to find the profile', () => {
        expect(() => starRailStation.read(SRS, { adapter: starRail, uid: '', servers: STAR_RAIL_SERVERS })).toThrow(
            'uid_required',
        );
        expect(() =>
            starRailStation.read(SRS, { adapter: starRail, uid: '700000012', servers: STAR_RAIL_SERVERS }),
        ).toThrow('profile_not_found');
    });
});

describe('rngMoe', () => {
    it('detects rng.moe backups', () => {
        expect(rngMoe.detect(RNG)).toBe(true);
        expect(rngMoe.detect(SRS)).toBe(false);
        expect(rngMoe.detect({ game: 'Neverness to Everness', records: [] })).toBe(false);
    });

    it('reads the profile bound to the uid', () => {
        const entry = rngMoe.read(RNG, { adapter: zenless, uid: '1000008521', servers: ZENLESS_SERVERS });

        expect(entry.uid).toBe('1000008521');
        expect(entry.timezone).toBe(-5);
        expect(entry.list[0]).toEqual({
            id: '1720062000000029421',
            item_id: '1121',
            name: '',
            item_type: '',
            rank_type: '4',
            count: '1',
            time: '2025-12-16 22:44:20',
            gacha_type: '2',
            gacha_id: '2001001',
        });
    });

    it('keeps unknown gacha types as they are', () => {
        expect(
            rngMoe.read(RNG, { adapter: zenless, uid: '1000008521', servers: ZENLESS_SERVERS }).list[1].gacha_type,
        ).toBe('9001');
    });

    it('falls back to the current profile and reports its uid', () => {
        const entry = rngMoe.read(RNG, { adapter: zenless, uid: '', servers: ZENLESS_SERVERS });

        expect(entry.uid).toBe('1503238463');
        expect(entry.timezone).toBe(1);
    });

    it('rejects backups from other games', () => {
        expect(() =>
            rngMoe.read({ ...RNG, game: 'hsr' }, { adapter: zenless, uid: '', servers: ZENLESS_SERVERS }),
        ).toThrow('unsupported_file');
    });
});

describe('readPullsFiles with backups', () => {
    const file = (text) => ({ text: async () => text });

    it('decodes Star Rail Station files before parsing JSON', async () => {
        const encoded = `srs${LZString.compressToUTF16(JSON.stringify(SRS))}`;
        const entry = await readPullsFiles([file(encoded)], { gameName: 'Honkai: Star Rail', uid: '800000093' });

        expect(entry.list).toHaveLength(2);
    });

    it('rejects backups the game does not list', async () => {
        await expect(
            readPullsFiles([file(JSON.stringify(RNG))], { gameName: 'Honkai: Star Rail', uid: '1' }),
        ).rejects.toThrow('unsupported_file');
    });
});

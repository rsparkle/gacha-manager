import { describe, expect, it } from 'vitest';
import paimonMoe from '../../../src/shared/pulls/importers/paimonMoe.js';
import nteHistoryExporter from '../../../src/shared/pulls/importers/nteHistoryExporter.js';
import { importersFor } from '../../../src/shared/pulls/importers/index.js';
import { PULL_ADAPTERS } from '../../../src/shared/pulls/index.js';

const genshin = PULL_ADAPTERS['Genshin Impact'];
const neverness = PULL_ADAPTERS['Neverness To Everness'];

const GENSHIN_SERVERS = {
    America: { uid_prefix: ['6', '16'], utc_offset: -5 },
    Europe: { uid_prefix: ['7', '17'], utc_offset: 1 },
    Asia: { uid_prefix: ['8', '18'], utc_offset: 8 },
};

function nteFile(records, overrides = {}) {
    return {
        format: 'nte-history-export',
        format_version: 1,
        banner: { id: 'Arc_MiracleBox' },
        user_uid: '218214765297',
        records,
        ...overrides,
    };
}

const nteRecord = (timestamp, ordinal, overrides = {}) => ({
    uid: `hash-${timestamp}-${ordinal}`,
    pool_group_id: 'Arc_MiracleBox',
    timestamp,
    timestamp_group_ordinal: ordinal,
    reward_type: 'arc',
    reward_id: 'fork_dustbin',
    reward_name: 'Dangerous Game',
    reward_rank: 'B',
    ...overrides,
});

describe('nteHistoryExporter', () => {
    it('detects its format only', () => {
        expect(nteHistoryExporter.detect(nteFile([]))).toBe(true);
        expect(nteHistoryExporter.detect({ info: { version: 'v4.0' } })).toBe(false);
        expect(nteHistoryExporter.detect(null)).toBe(false);
    });

    it('maps records to stored records', () => {
        const record = nteRecord('2026-07-07 22:22:40', 0, {
            reward_type: 'character',
            reward_id: '1076',
            reward_name: 'Shinku',
            reward_rank: 'S',
            roll_result: 0,
            result_type: 'points_gift',
            quantity: 1,
        });

        const { uid, list } = nteHistoryExporter.read(nteFile([record]), { adapter: neverness });

        expect(uid).toBe('218214765297');
        expect(list).toEqual([
            {
                id: `${Date.UTC(2026, 6, 7, 22, 22, 40) / 1000}999999999`,
                gacha_type: 'Arc_MiracleBox',
                item_id: '1076',
                name: 'Shinku',
                item_type: 'character',
                rank_type: '5',
                count: '1',
                time: '2026-07-07 22:22:40',
                result_type: 'points_gift',
                roll_result: '0',
            },
        ]);
    });

    it('orders newest-first records chronologically, with ordinal 0 as the newest in a group', () => {
        const records = [
            nteRecord('2026-08-18 23:27:32', 0, { reward_name: 'Newest' }),
            nteRecord('2026-08-18 23:27:32', 1, { reward_name: 'Middle' }),
            nteRecord('2026-07-16 13:24:48', 0, { reward_name: 'Oldest' }),
        ];

        const { list } = nteHistoryExporter.read(nteFile(records), { adapter: neverness });

        expect(list.map((r) => r.name)).toEqual(['Oldest', 'Middle', 'Newest']);
        expect([...list].sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1))).toEqual(list);
    });

    it('gives the same pull the same id across exports', () => {
        const a = nteHistoryExporter.read(nteFile([nteRecord('2026-07-16 13:24:48', 3, { uid: 'v1' })]), {
            adapter: neverness,
        });
        const b = nteHistoryExporter.read(nteFile([nteRecord('2026-07-16 13:24:48', 3, { uid: 'v2' })]), {
            adapter: neverness,
        });

        expect(a.list[0].id).toBe(b.list[0].id);
    });

    it('flags chase rewards and the free reward after every 10th pull', () => {
        const board = (timestamp, ordinal, overrides) =>
            nteRecord(timestamp, ordinal, {
                pool_group_id: 'Lottery_LimitedCharacter',
                result_type: 'dice',
                roll_result: 3,
                ...overrides,
            });
        const gift = { result_type: 'points_gift', roll_result: 0, reward_rank: 'A', reward_type: 'character' };
        const chase = { result_type: 'chase_reward', roll_result: -4, reward_type: 'item' };
        const singles = Array.from({ length: 7 }, (_, index) => board(`2026-07-07 22:00:0${index}`, 0));
        const shapes = { 8: gift, 7: gift, 6: chase };
        const tenPull = Array.from({ length: 12 }, (_, index) => board('2026-07-28 23:44:20', index, shapes[index]));

        const { list } = nteHistoryExporter.read(nteFile([...tenPull, ...singles]), { adapter: neverness });
        const flagged = list.filter((record) => record.bonus);

        expect(list).toHaveLength(19);
        expect(flagged.map((record) => record.result_type)).toEqual(['points_gift', 'chase_reward']);
        expect(flagged[0].id).toBe(
            `${Date.UTC(2026, 6, 28, 23, 44, 20) / 1000}${String(999999999 - 8).padStart(9, '0')}`,
        );
    });

    it('finds the bonus rhythm when the history starts mid-cycle', () => {
        const gift = { result_type: 'points_gift', roll_result: 0, reward_rank: 'A', reward_type: 'character' };
        const board = (timestamp, ordinal, overrides) =>
            nteRecord(timestamp, ordinal, {
                pool_group_id: 'Lottery_LimitedCharacter',
                result_type: 'dice',
                roll_result: 3,
                ...overrides,
            });
        const partial = [0, 1, 2].map((ordinal) => board('2026-08-18 23:21:45', ordinal, ordinal === 0 ? gift : {}));
        const tenPull = Array.from({ length: 11 }, (_, ordinal) =>
            board('2026-08-18 23:22:25', ordinal, ordinal === 6 || ordinal === 2 ? gift : {}),
        );

        const { list } = nteHistoryExporter.read(nteFile([...tenPull, ...partial]), { adapter: neverness });

        expect(list.filter((record) => record.bonus).map((record) => record.id)).toEqual([
            `${Date.UTC(2026, 7, 18, 23, 22, 25) / 1000}${999999999 - 6}`,
        ]);
    });

    it('takes the timezone from the account region', () => {
        const servers = { America: { utc_offset: -5 }, SEA: { utc_offset: 8 } };
        const file = nteFile([nteRecord('2026-07-16 13:24:48', 0)], { account_region: 'NA_SA' });

        expect(nteHistoryExporter.read(file, { adapter: neverness, servers }).timezone).toBe(-5);
    });

    it('rejects unknown versions, missing uids and empty files', () => {
        const read = (data) => () => nteHistoryExporter.read(data, { adapter: neverness });

        expect(read(nteFile([], { format_version: 2 }))).toThrow('unsupported_export_version');
        expect(read(nteFile([nteRecord('2026-01-01 00:00:00', 0)], { user_uid: '' }))).toThrow('uid_required');
        expect(read(nteFile([]))).toThrow('no_pulls_found');
    });
});

describe('paimonMoe', () => {
    const file = {
        'wish-uid': '700000001',
        'wish-counter-character-event': {
            pulls: [
                { type: 'character', id: 'raiden_shogun', time: '2026-01-01 10:00:00' },
                { type: 'weapon', id: 'the_catch', time: '2026-01-01 10:00:00' },
            ],
        },
        'wish-counter-standard': { pulls: [{ type: 'character', id: 'diluc', time: '2026-01-02 10:00:00' }] },
    };

    it('detects its format only', () => {
        expect(paimonMoe.detect(file)).toBe(true);
        expect(paimonMoe.detect({ info: { version: 'v4.0' } })).toBe(false);
    });

    it('maps pulls to stored records', () => {
        const { uid, timezone, list } = paimonMoe.read(file, { adapter: genshin, servers: GENSHIN_SERVERS });

        expect(uid).toBe('700000001');
        expect(timezone).toBe(1);
        expect(list.map((r) => [r.name, r.item_type, r.uigf_gacha_type])).toEqual([
            ['Raiden Shogun', 'Character', '301'],
            ['The Catch', 'Weapon', '301'],
            ['Diluc', 'Character', '200'],
        ]);
    });

    it('gives pulls in the same second increasing ids', () => {
        const [first, second] = paimonMoe.read(file, { adapter: genshin }).list;

        expect(BigInt(second.id) - BigInt(first.id)).toBe(1n);
    });

    it('needs a uid from the file or the account', () => {
        const withoutUid = { ...file, 'wish-uid': undefined };

        expect(() => paimonMoe.read(withoutUid, { adapter: genshin })).toThrow('uid_required');
        expect(paimonMoe.read(withoutUid, { adapter: genshin, uid: '800000001' }).uid).toBe('800000001');
    });

    it('takes the timezone from the server matching the longest uid prefix', () => {
        const read = (uid) =>
            paimonMoe.read({ ...file, 'wish-uid': uid }, { adapter: genshin, servers: GENSHIN_SERVERS });

        expect(read('1600000001').timezone).toBe(-5);
        expect(read('1700000001').timezone).toBe(1);
        expect(read('500000001').timezone).toBe(8);
    });
});

describe('importersFor', () => {
    it('lists the file importers that support the game', () => {
        const labels = (gameName) => importersFor(PULL_ADAPTERS[gameName]).map((importer) => importer.label);

        expect(labels('Genshin Impact')).toEqual(['paimon.moe']);
        expect(labels('Honkai: Star Rail')).toEqual(['Star Rail Station']);
        expect(labels('Zenless Zone Zero')).toEqual(['rng.moe']);
        expect(labels('Neverness To Everness')).toEqual(["Golumpa's nte-exporter"]);
        expect(importersFor(undefined)).toEqual([]);
    });
});

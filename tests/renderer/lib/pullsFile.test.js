import { describe, expect, it } from 'vitest';
import { readPullsFiles } from '../../../src/renderer/lib/pullsFile.js';

const NTE = 'Neverness To Everness';

const file = (data) => ({ text: async () => (typeof data === 'string' ? data : JSON.stringify(data)) });

const nteRecord = (timestamp, ordinal, uid) => ({
    uid,
    pool_group_id: 'Arc_MiracleBox',
    timestamp,
    timestamp_group_ordinal: ordinal,
    reward_type: 'arc',
    reward_name: `Arc ${timestamp} ${ordinal}`,
    reward_rank: 'B',
});

const nteFile = (records, userUid = '218214765297') => ({
    format: 'nte-history-export',
    format_version: 1,
    banner: { id: 'Arc_MiracleBox' },
    user_uid: userUid,
    records,
});

describe('readPullsFiles', () => {
    it('merges overlapping exports even when their record hashes differ', async () => {
        const older = nteFile([
            nteRecord('2026-07-16 13:24:48', 0, 'old-a'),
            nteRecord('2026-07-16 13:24:48', 1, 'old-b'),
            nteRecord('2026-05-23 11:56:51', 0, 'old-c'),
        ]);
        const newer = nteFile([
            nteRecord('2026-08-18 23:27:32', 0, 'new-a'),
            nteRecord('2026-07-16 13:24:48', 0, 'new-b'),
            nteRecord('2026-07-16 13:24:48', 1, 'new-c'),
        ]);

        const entry = await readPullsFiles([file(older), file(newer)], { gameName: NTE, uid: '' });

        expect(entry.uid).toBe('218214765297');
        expect(entry.list.map((r) => r.time)).toEqual([
            '2026-05-23 11:56:51',
            '2026-07-16 13:24:48',
            '2026-07-16 13:24:48',
            '2026-08-18 23:27:32',
        ]);
    });

    it('rejects files from different uids', async () => {
        const a = nteFile([nteRecord('2026-01-01 00:00:00', 0, 'a')], '1');
        const b = nteFile([nteRecord('2026-01-02 00:00:00', 0, 'b')], '2');

        await expect(readPullsFiles([file(a), file(b)], { gameName: NTE, uid: '' })).rejects.toThrow('mixed_uids');
    });

    it('rejects formats the game does not support', async () => {
        const paimon = { 'wish-counter-standard': { pulls: [] } };

        await expect(readPullsFiles([file(paimon)], { gameName: NTE, uid: '1' })).rejects.toThrow('unsupported_file');
    });

    it('reads UIGF files when no importer matches', async () => {
        const uigf = {
            info: { version: 'v4.0' },
            nte: [{ uid: '5', list: [{ id: '1', time: '2026-01-01 00:00:00' }] }],
        };

        expect((await readPullsFiles([file(uigf)], { gameName: NTE, uid: '5' })).uid).toBe('5');
    });

    it('rejects invalid JSON, no files and unknown games', async () => {
        await expect(readPullsFiles([file('{nope')], { gameName: NTE })).rejects.toThrow('invalid_file');
        await expect(readPullsFiles([], { gameName: NTE })).rejects.toThrow('no_pulls_found');
        await expect(readPullsFiles([file({})], { gameName: 'Infinity Nikki' })).rejects.toThrow('unsupported_game');
    });
});

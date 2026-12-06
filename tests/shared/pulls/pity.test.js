import { beforeEach, describe, expect, it } from 'vitest';
import { averagePity, bannerStats, pityTier, standardMatcher } from '../../../src/shared/pulls/pity.js';
import { PULL_ADAPTERS } from '../../../src/shared/pulls/index.js';

const genshin = PULL_ADAPTERS['Genshin Impact'];
const zenless = PULL_ADAPTERS['Zenless Zone Zero'];
const neverness = PULL_ADAPTERS['Neverness To Everness'];

let nextId;

beforeEach(() => {
    nextId = 0;
});

const pull = (rank, name, gachaType = '301', time = '2026-01-01 00:00:00') => ({
    id: String(++nextId),
    rank_type: rank,
    name,
    gacha_type: gachaType,
    uigf_gacha_type: gachaType === '400' ? '301' : gachaType,
    time,
});

const filler = (count, gachaType = '301', rank = '3') =>
    Array.from({ length: count }, () => pull(rank, 'Filler', gachaType));

const banner = (adapter, id) => adapter.banners.find((b) => b.id === id);

const isStandard = standardMatcher(genshin.standardPool);
const isZenlessStandard = standardMatcher(zenless.standardPool);

describe('bannerStats', () => {
    it('counts pity, guarantees and 50:50 results', () => {
        const records = [
            ...filler(75),
            pull('5', 'Diluc'),
            ...filler(80),
            pull('5', 'Raiden Shogun'),
            ...filler(30),
            pull('5', 'Nahida'),
            ...filler(12),
        ];

        const [top] = bannerStats(genshin, banner(genshin, 'character'), records, isStandard).ranks;

        expect(top.history.map((p) => [p.name, p.pity, p.outcome])).toEqual([
            ['Nahida', 31, 'won'],
            ['Raiden Shogun', 81, 'guaranteed'],
            ['Diluc', 76, 'lost'],
        ]);
        expect(top).toMatchObject({ current: 12, guaranteed: false });
    });

    it('tracks the Capturing Radiance counter from 5.0 onwards', () => {
        const at = (rank, name, time) => pull(rank, name, '301', time);
        const records = [
            at('5', 'Diluc', '2024-08-01 12:00:00'),
            at('5', 'Nahida', '2024-08-02 12:00:00'),
            at('5', 'Mona', '2024-09-01 12:00:00'),
            at('5', 'Furina', '2024-09-02 12:00:00'),
            at('5', 'Qiqi', '2024-10-01 12:00:00'),
            at('5', 'Neuvillette', '2024-10-02 12:00:00'),
        ];

        const stats = (list) => bannerStats(genshin, banner(genshin, 'character'), list, isStandard).ranks[0];

        expect(stats(records.slice(0, 2)).radiance).toBe(1);
        expect(stats(records.slice(0, 4)).radiance).toBe(2);
        expect(stats(records).radiance).toBe(3);

        const forced = stats([...records, at('5', 'Mavuika', '2024-11-01 12:00:00')]);

        expect(forced.radiance).toBe(1);
        expect(forced.history[0].outcome).toBe('guaranteed');
        expect(forced.history.map((p) => p.winChance)).toEqual([null, null, 6 / 11, null, 0.5, null, null]);
    });

    it('is guaranteed after losing', () => {
        const [top] = bannerStats(
            genshin,
            banner(genshin, 'character'),
            [...filler(10), pull('5', 'Qiqi')],
            isStandard,
        ).ranks;

        expect(top.guaranteed).toBe(true);
        expect(top.current).toBe(0);
    });

    it('shares pity between pools that poolOf groups', () => {
        const records = [...filler(40, '301'), ...filler(39, '400'), pull('5', 'Furina', '400')];

        const stats = bannerStats(genshin, banner(genshin, 'character'), records);

        expect(stats.total).toBe(80);
        expect(stats.ranks[0].history[0].pity).toBe(80);
    });

    it('ignores pulls from other banners', () => {
        const records = [...filler(10, '200'), pull('5', 'Diluc', '200'), ...filler(5)];

        const stats = bannerStats(genshin, banner(genshin, 'character'), records);

        expect(stats.total).toBe(5);
        expect(stats.ranks[0].history).toEqual([]);
    });

    it('only counts standard items as losses from the date they joined the standard pool', () => {
        const records = [
            pull('5', 'Tighnari', '301', '2022-08-24 12:00:00'),
            pull('5', 'Tighnari', '301', '2022-10-01 12:00:00'),
        ];

        const [top] = bannerStats(genshin, banner(genshin, 'character'), records, isStandard).ranks;

        expect(top.history.map((p) => p.outcome)).toEqual(['lost', 'won']);
    });

    it('matches standard items regardless of apostrophes', () => {
        const [top] = bannerStats(
            genshin,
            banner(genshin, 'weapon'),
            [pull('5', 'Amos’ Bow', '302')],
            isStandard,
        ).ranks;

        expect(top.history[0].outcome).toBe('lost');
    });

    it('counts every rate-up item as a win without a standard matcher', () => {
        const [top] = bannerStats(genshin, banner(genshin, 'character'), [pull('5', 'Diluc')]).ranks;

        expect(top.history[0].outcome).toBe('won');
    });

    it('leaves Chronicled Wish results unjudged since the designated item is unknown', () => {
        const [top] = bannerStats(
            genshin,
            banner(genshin, 'chronicled'),
            [pull('5', 'Diluc', '500'), pull('5', 'Venti', '500')],
            isStandard,
        ).ranks;

        expect(top.history.map((p) => p.outcome)).toEqual([null, null]);
        expect(top.guaranteed).toBe(false);
    });

    it('has no 50:50 results on banners without rate-up', () => {
        const [top] = bannerStats(genshin, banner(genshin, 'standard'), [pull('5', 'Diluc', '200')], isStandard).ranks;

        expect(top.history[0].outcome).toBeNull();
    });

    it('uses the rank types from the adapter', () => {
        const records = [pull('3', 'Anby', '2'), pull('4', 'Grace', '2'), pull('2', 'Filler', '2')];

        const [s, a] = bannerStats(zenless, banner(zenless, 'exclusive'), records, isZenlessStandard).ranks;

        expect([s.id, s.history.map((p) => p.outcome)]).toEqual(['top', ['lost']]);
        expect([a.id, a.history.length, a.current]).toEqual(['mid', 1, 1]);
    });

    it('guarantees the first S rank of each Rescreening period without using a carried guarantee', () => {
        const at = (rank, name, period) => ({ ...pull(rank, name, '102'), gacha_id: period });
        const records = [
            at('4', 'Miyabi', '102001'),
            at('4', 'Grace', '102001'),
            at('4', 'Jane', '102002'),
            at('4', 'Ellen', '102002'),
            at('4', 'Lycaon', '102002'),
        ];

        const [s] = bannerStats(zenless, banner(zenless, 'rescreening'), records, isZenlessStandard).ranks;

        expect(s.history.map((p) => p.outcome).reverse()).toEqual([
            'guaranteed',
            'lost',
            'guaranteed',
            'guaranteed',
            'lost',
        ]);
        expect(s.guaranteed).toBe(true);
    });

    it('resets lower rank pity on higher ranks only when the rule says so', () => {
        const records = [
            pull('2', 'Filler', '2'),
            pull('2', 'Filler', '2'),
            pull('4', 'Grace', '2'),
            pull('2', 'Filler', '2'),
        ];

        const exclusive = banner(zenless, 'exclusive');
        const [, reset] = bannerStats(zenless, exclusive, records).ranks;
        const [, kept] = bannerStats(zenless, { ...exclusive, pity: { mid: { hard: 10 } } }, records).ranks;

        expect(reset.current).toBe(1);
        expect(kept.current).toBe(4);
    });

    it('marks standard NTE arcs as lost without a guarantee', () => {
        const arc = (rank, name) => ({ ...pull(rank, name, 'Arc_MiracleBox'), item_type: 'arc' });
        const records = [
            arc('3', 'Be Happy'),
            arc('5', 'Raging Flames'),
            arc('5', 'Raging Flames'),
            arc('5', 'Ravenous Blade'),
        ];

        const [top] = bannerStats(
            neverness,
            banner(neverness, 'arc'),
            records,
            standardMatcher(neverness.standardPool),
        ).ranks;

        expect(top.history.map((p) => p.outcome)).toEqual(['won', 'lost', 'lost']);
        expect(top).toMatchObject({ guaranteed: false });
    });

    it('tracks NTE arc featured pity through lost S ranks', () => {
        const arc = (rank, name) => ({ ...pull(rank, name, 'Arc_MiracleBox'), item_type: 'arc' });
        const records = [
            arc('5', 'Ravenous Blade'),
            arc('3', 'Be Happy'),
            arc('3', 'Be Happy'),
            arc('5', 'Raging Flames'),
            arc('3', 'Be Happy'),
        ];

        const [top] = bannerStats(
            neverness,
            banner(neverness, 'arc'),
            records,
            standardMatcher(neverness.standardPool),
        ).ranks;

        expect(top).toMatchObject({ current: 1, featuredCurrent: 4 });
    });

    it('marks the NTE arc forced by featured pity as guaranteed', () => {
        const arc = (rank, name) => ({ ...pull(rank, name, 'Arc_MiracleBox'), item_type: 'arc' });
        const stats = (featuredAt) =>
            bannerStats(
                neverness,
                banner(neverness, 'arc'),
                [
                    ...Array.from({ length: 39 }, () => arc('3', 'Be Happy')),
                    arc('5', 'Raging Flames'),
                    ...Array.from({ length: featuredAt - 41 }, () => arc('3', 'Be Happy')),
                    arc('5', 'Ravenous Blade'),
                ],
                standardMatcher(neverness.standardPool),
            ).ranks[0];

        expect(stats(80).history.map((p) => p.outcome)).toEqual(['guaranteed', 'lost']);
        expect(stats(79).history.map((p) => p.outcome)).toEqual(['won', 'lost']);
    });

    it('has no 50:50 on NTE boards and skips bonus rows, items and cosmetics', () => {
        const board = (rank, name, itemType, extra = {}) => ({
            ...pull(rank, name, 'Lottery_LimitedCharacter'),
            item_type: itemType,
            ...extra,
        });
        const records = [
            board('3', 'Filler', 'arc'),
            board('5', 'Solid Dice', 'item'),
            board('5', 'Surfing Among Stars', 'cosmetic'),
            board('4', 'Skia', 'character', { bonus: true }),
            board('5', 'Warp Piece', 'item', { bonus: true }),
            board('5', 'Shinku', 'character'),
            board('4', 'Lost Piece', 'item'),
        ];

        const stats = bannerStats(neverness, banner(neverness, 'limited'), records);
        const [top, mid] = stats.ranks;

        expect(stats.total).toBe(5);
        expect(top.history.map((p) => p.outcome)).toEqual([null]);
        expect(top.current).toBe(1);
        expect(top.history[0]).toMatchObject({ name: 'Shinku', pity: 4, outcome: null });
        expect(mid.history).toEqual([]);
    });
});

describe('averagePity', () => {
    it('averages the pity of the given pulls', () => {
        expect(averagePity([{ pity: 10 }, { pity: 20 }])).toBe(15);
    });

    it('is null without pulls', () => {
        expect(averagePity([])).toBeNull();
    });
});

describe('pityTier', () => {
    const rule = { hard: 90, soft: 74 };

    it.each([
        [1, 'low'],
        [53, 'low'],
        [54, 'mid'],
        [73, 'mid'],
        [74, 'high'],
        [90, 'high'],
    ])('%i -> %s', (pity, tier) => {
        expect(pityTier(pity, rule)).toBe(tier);
    });

    it('falls back to 80% of hard pity without soft pity', () => {
        expect(pityTier(39, { hard: 50 })).toBe('mid');
        expect(pityTier(40, { hard: 50 })).toBe('high');
    });

    it('has no tier without hard pity', () => {
        expect(pityTier(10, { hard: null })).toBeNull();
    });
});

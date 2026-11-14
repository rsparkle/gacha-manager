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
        expect(top).toMatchObject({ count: 3, current: 12, guaranteed: false, won: 1, lost: 1 });
        expect(top.pityAvg).toBeCloseTo(188 / 3);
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
        expect(stats.ranks[0].count).toBe(0);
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

    it('has no 50:50 results on banners without rate-up', () => {
        const [top] = bannerStats(genshin, banner(genshin, 'standard'), [pull('5', 'Diluc', '200')], isStandard).ranks;

        expect(top.history[0].outcome).toBeNull();
        expect([top.won, top.lost]).toEqual([0, 0]);
    });

    it('uses the rank types from the adapter', () => {
        const records = [pull('3', 'Anby', '2'), pull('4', 'Grace', '2'), pull('2', 'Filler', '2')];

        const [s, a] = bannerStats(zenless, banner(zenless, 'exclusive'), records, isZenlessStandard).ranks;

        expect([s.label, s.count, s.history[0].outcome]).toEqual(['S', 1, 'lost']);
        expect([a.label, a.count, a.current]).toEqual(['A', 1, 1]);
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

    it('works without pity rules', () => {
        const records = [
            pull('5', 'Shinku', 'Lottery_LimitedCharacter'),
            pull('3', 'Filler', 'Lottery_LimitedCharacter'),
        ];

        const [top] = bannerStats(neverness, banner(neverness, 'limited'), records).ranks;

        expect(top).toMatchObject({ count: 1, current: 1, won: 0, lost: 0 });
        expect(top.history[0].outcome).toBeNull();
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

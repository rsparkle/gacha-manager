import { beforeEach, describe, expect, it } from 'vitest';
import {
    analyzePulls,
    buildPeriods,
    coinRecord,
    longestStreak,
    luckSeries,
    mostPulled,
    multiPulls,
    patchStarts,
    periodSeries,
    pityTrail,
    rankName,
    rankPlural,
} from '../../../src/shared/pulls/insights.js';
import { PULL_ADAPTERS } from '../../../src/shared/pulls/index.js';

const genshin = PULL_ADAPTERS['Genshin Impact'];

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

const filler = (count, gachaType = '301', time) =>
    Array.from({ length: count }, () => pull('3', 'Filler', gachaType, time));

describe('rankName', () => {
    it('keeps star labels and names letter ranks', () => {
        expect(rankName({ label: '5★' })).toBe('5★');
        expect(rankName({ label: 'S' })).toBe('S-rank');
    });

    it('uses the plural from the rank or adds an s', () => {
        expect(rankPlural({ label: '5★', plural: 'five-stars' })).toBe('five-stars');
        expect(rankPlural({ label: 'S' })).toBe('S-ranks');
    });
});

describe('patchStarts', () => {
    it('merges adapter history with config patches', () => {
        const starts = patchStarts(genshin, [{ version: '9.9', version_start: '2030-01-01' }]);

        expect(starts[0]).toEqual({ label: '1.0', start: '2020-09-28' });
        expect(starts.at(-1)).toEqual({ label: '9.9', start: '2030-01-01' });
    });
});

describe('buildPeriods', () => {
    const starts = [
        { label: '1.0', start: '2026-01-01' },
        { label: '1.1', start: '2026-02-12' },
        { label: '1.2', start: '2026-03-26' },
        { label: '1.3', start: '2026-05-07' },
    ];

    it('runs from the patch of the first pull to today', () => {
        const records = [pull('3', 'A', '301', '2026-02-20 10:00:00')];

        expect(buildPeriods(starts, records, '2026-04-01').list.map((p) => p.label)).toEqual(['1.1', '1.2']);
    });

    it('falls back to months without patch data', () => {
        const records = [pull('3', 'A', '301', '2026-01-20 10:00:00')];

        expect(buildPeriods([], records, '2026-03-02')).toEqual({
            kind: 'month',
            list: [
                { label: 'Jan 26', start: '2026-01-01' },
                { label: 'Feb 26', start: '2026-02-01' },
                { label: 'Mar 26', start: '2026-03-01' },
            ],
        });
    });
});

describe('analyzePulls', () => {
    const periods = [
        { label: '1.0', start: '2026-01-01' },
        { label: '1.1', start: '2026-02-12' },
    ];

    it('tags every pull with banner, period, pity and outcome', () => {
        const records = [
            ...filler(9, '301', '2026-01-02 10:00:00'),
            pull('5', 'Diluc', '301', '2026-01-02 10:00:00'),
            pull('4', 'Bennett', '200', '2026-01-05 10:00:00'),
            pull('5', 'Nahida', '400', '2026-02-20 10:00:00'),
        ];

        const isStandard = (record) => record.name === 'Diluc';
        const { pulls, banners } = analyzePulls(genshin, records, { periods, isStandard });
        const [diluc, bennett, nahida] = pulls.filter((p) => p.rank);

        expect(diluc).toMatchObject({ bannerId: 'character', period: 0, pity: 10, kind: 'lost' });
        expect(bennett).toMatchObject({ bannerId: 'standard', rank: 'mid', kind: null });
        expect(nahida).toMatchObject({ bannerId: 'character', period: 1, pity: 1, kind: 'guaranteed' });
        expect(banners.find((b) => b.id === 'character')).toMatchObject({
            total: 11,
            current: 0,
            top: { count: 2, pityAvg: 5.5, won: 0, lost: 1 },
            mid: { count: 0, pityAvg: null },
        });
        expect(banners.find((b) => b.id === 'beginner').oneTime).toBe(true);
    });

    it('marks 75:25 outcomes and leaves banners without a rate-up as other', () => {
        const { pulls } = analyzePulls(genshin, [pull('5', 'Amos’ Bow', '302'), pull('5', 'Diluc', '200')]);

        expect(pulls[0]).toMatchObject({ kind: 'won', rateUp: '75:25' });
        expect(pulls[1].kind).toBe('other');
    });
});

describe('sections', () => {
    const top = (pity, extra = {}) => ({ rank: 'top', pity, bannerId: 'character', name: 'X', ...extra });

    it('counts pulls and tops per period', () => {
        const pulls = [{ period: 0, rank: null }, top(1, { period: 1 }), { period: 1, rank: 'mid' }];
        const periods = [{ label: 'a' }, { label: 'b' }];

        expect(periodSeries(pulls, periods).map((p) => [p.label, p.count, p.tops.length])).toEqual([
            ['a', 1, 0],
            ['b', 2, 1],
        ]);
        expect(periodSeries(pulls, periods, 1).map((p) => p.index)).toEqual([1]);
    });

    it('adds up luck against the expected pity', () => {
        const rules = new Map([['character', { hard: 10 }]]);
        const points = luckSeries([top(1), top(10), { ...top(5), bannerId: 'other' }], rules);

        expect(points).toHaveLength(2);
        expect(points[0].value).toBeGreaterThan(0);
        expect(points[1].value).toBeLessThan(points[0].value);
    });

    it('moves luck up on a won 75:25 by less than it drops on a lost one', () => {
        const rules = new Map([['character', { hard: 10, rateUp: '75:25' }]]);
        const [plain] = luckSeries([top(5)], rules);
        const [won] = luckSeries([top(5, { kind: 'won' })], rules);
        const [lost] = luckSeries([top(5, { kind: 'lost' })], rules);

        expect(won.value - plain.value).toBeCloseTo((plain.value - lost.value) / 3);
    });

    it('keeps 75:25 results out of the 50:50 record', () => {
        const record = coinRecord([
            top(1, { kind: 'won', rateUp: '75:25' }),
            top(1, { kind: 'lost', rateUp: '50:50' }),
        ]);

        expect(record).toMatchObject({ flips: [false], won: 0, lost: 1 });
    });

    it('moves luck up on a won 50:50 and down on a lost one', () => {
        const rules = new Map([['character', { hard: 10, rateUp: '50:50' }]]);
        const [plain] = luckSeries([top(5)], rules);
        const [won] = luckSeries([top(5, { kind: 'won' })], rules);
        const [lost] = luckSeries([top(5, { kind: 'lost' })], rules);
        const [guaranteed] = luckSeries([top(5, { kind: 'guaranteed' })], rules);

        expect(won.value).toBeGreaterThan(plain.value);
        expect(lost.value).toBeLessThan(plain.value);
        expect(guaranteed.value).toBe(plain.value);
        expect(won.value + lost.value).toBeCloseTo(plain.value * 2);
    });

    it('skips guaranteed pulls in the coin record', () => {
        const record = coinRecord([top(1, { kind: 'lost' }), top(1, { kind: 'guaranteed' }), top(1, { kind: 'won' })]);

        expect(record).toMatchObject({ flips: [false, true], won: 1, lost: 1, guaranteed: 1, rate: 0.5 });
        expect(longestStreak([true, true, false, true], true)).toBe(2);
    });

    it('ranks the most pulled items', () => {
        const pulls = ['B', 'A', 'B', 'C'].map((name) => ({ rank: 'mid', name }));

        expect(mostPulled(pulls, 'mid', 2)).toEqual([
            { name: 'B', count: 2 },
            { name: 'A', count: 1 },
        ]);
    });

    it('draws the pity counter and resets on tops', () => {
        const trail = pityTrail([{ rank: null }, top(2), { rank: 'mid' }]);

        expect(trail.points.map((p) => p.pity)).toEqual([1, 2, 1]);
        expect(trail.current).toBe(1);
    });

    it('groups multi-pulls by banner and time', () => {
        const pulls = [
            { bannerId: 'a', time: 't1' },
            { bannerId: 'a', time: 't1' },
            { bannerId: 'b', time: 't1' },
            { bannerId: 'a', time: 't2' },
        ];

        expect(multiPulls(pulls).map((g) => g.length)).toEqual([2, 1, 1]);
    });
});

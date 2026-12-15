import { beforeEach, describe, expect, it } from 'vitest';
import {
    analyzePulls,
    buildPeriods,
    coinRecord,
    cosmeticCollection,
    longestStreak,
    luckSeries,
    mergeLosses,
    mergeLuck,
    mostPulled,
    multiPulls,
    patchStarts,
    periodSeries,
    pityHistogram,
    pityTrail,
    pullSummary,
} from '../../../src/shared/pulls/insights.js';
import { periodRange, rankName, rankPlural } from '../../../src/shared/pulls/format.js';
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
        const starts = patchStarts(genshin, { patches: [{ version: '9.9', version_start: '2030-01-01' }] });

        expect(starts[0]).toMatchObject({ label: '1.0', start: '2020-09-28' });
        expect(starts.at(-1)).toMatchObject({ label: '9.9', start: '2030-01-01' });
    });

    it('keeps the exact adapter instant', () => {
        const start = patchStarts(genshin).find((period) => period.label === '1.1');

        expect(start.at).toBe(Date.parse('2020-11-11T06:00:00+08:00') / 1000);
    });

    it('starts config patches at maintenance in the game offset', () => {
        const game = {
            global_utc_offset: 8,
            maintenance: { first_phase: { start: '06:00', duration: '05:00' } },
            patches: [{ version: '9.9', version_start: '2030-01-01' }],
        };

        expect(patchStarts(null, game)[0].at).toBe(Date.parse('2030-01-01T06:00:00+08:00') / 1000);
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

        const now = Date.parse('2026-04-01T12:00:00+08:00');

        expect(buildPeriods(starts, records, { now }).list.map((p) => p.label)).toEqual(['1.1', '1.2']);
    });

    it('falls back to months without patch data', () => {
        const records = [pull('3', 'A', '301', '2026-01-20 10:00:00')];
        const now = Date.parse('2026-03-02T12:00:00+08:00');

        expect(buildPeriods([], records, { now })).toEqual({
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
        });
        expect(banners.find((b) => b.id === 'beginner').oneTime).toBe(true);
    });

    it('marks 75:25 outcomes and leaves banners without a rate-up as other', () => {
        const { pulls } = analyzePulls(genshin, [pull('5', 'Amos’ Bow', '302'), pull('5', 'Diluc', '200')]);

        expect(pulls[0]).toMatchObject({ kind: 'won', rateUp: '75:25' });
        expect(pulls[1].kind).toBe('other');
    });

    it('places pulls by the exact patch start in the record timezone', () => {
        const exact = [
            { label: '1.0', start: '2026-01-01', at: Date.parse('2026-01-01T06:00:00+08:00') / 1000 },
            { label: '1.1', start: '2026-02-12', at: Date.parse('2026-02-12T06:00:00+08:00') / 1000 },
        ];
        const records = [pull('3', 'A', '301', '2026-02-11 17:59:59'), pull('3', 'B', '301', '2026-02-11 18:00:00')];
        const { pulls } = analyzePulls(genshin, records, { periods: exact, timezone: -4 });

        expect(pulls.map((p) => p.period)).toEqual([0, 1]);
    });

    it('gives mixed banners copy settings for both characters and weapons', () => {
        const { banners } = analyzePulls(genshin, []);
        const byId = Object.fromEntries(banners.map((banner) => [banner.id, banner]));

        expect(byId.chronicled).toMatchObject({ characters: false, copySymbol: 'R', maxCopies: 5 });
        expect(byId.chronicled.mixed).toEqual({
            character: { characters: true, copySymbol: 'C', maxCopies: 7 },
            weapon: { characters: false, copySymbol: 'R', maxCopies: 5 },
        });
        expect(byId.character.mixed).toBeNull();
    });
});

describe('sections', () => {
    const top = (pity, extra = {}) => ({ rank: 'top', pity, bannerId: 'character', name: 'X', ...extra });

    it('counts pulls per period', () => {
        const pulls = [{ period: 0, rank: null }, top(1, { period: 1 }), { period: 1, rank: 'mid' }];
        const periods = { kind: 'patch', list: [{ label: 'a' }, { label: 'b' }] };

        expect(periodSeries(pulls, periods).map((p) => [p.label, p.count])).toEqual([
            ['a', 1],
            ['b', 2],
        ]);
        expect(periodSeries(pulls, periods, 1).map((p) => p.index)).toEqual([1]);
    });

    it('ends each patch the day before the next one starts', () => {
        const list = [
            { label: '5.8', start: '2025-07-30' },
            { label: '6.0', start: '2025-09-10' },
        ];

        expect(periodSeries([], { kind: 'patch', list }).map((p) => [p.start, p.end])).toEqual([
            ['2025-07-30', '2025-09-09'],
            ['2025-09-10', null],
        ]);
        expect(periodSeries([], { kind: 'month', list }).map((p) => [p.start, p.end])).toEqual([
            [null, null],
            [null, null],
        ]);
    });

    it('summarizes pulls, tops, average pity and 50:50 rate', () => {
        const pulls = [{ rank: null }, top(10, { kind: 'won' }), top(70, { kind: 'lost' }), top(20, { kind: 'won' })];

        expect(pullSummary(pulls)).toEqual({ pulls: 4, tops: 3, avgPity: 100 / 3, winRate: 2 / 3 });
        expect(pullSummary([])).toEqual({ pulls: 0, tops: 0, avgPity: null, winRate: null });
    });

    const ranges = (histogram) => histogram.buckets.map((bucket) => `${bucket.from}-${bucket.to}`);

    it('buckets tops by pity', () => {
        const rule = { hard: 90, soft: 74, base: 0.006, step: 0.06 };
        const histogram = pityHistogram([top(3), top(73), top(78), top(90)], rule);
        const counts = Object.fromEntries(histogram.buckets.map((bucket) => [bucket.from, bucket.pulls.length]));

        expect(histogram.total).toBe(4);
        expect(ranges(histogram).slice(0, 2)).toEqual(['1-5', '6-10']);
        expect([counts[1], counts[71], counts[74], counts[80]]).toEqual([1, 1, 1, 1]);
    });

    it('breaks the group at soft pity and merges the unlikely tail of a ramp', () => {
        const histogram = pityHistogram([], { hard: 90, soft: 74, base: 0.006, step: 0.06 });

        expect(ranges(histogram).slice(-5)).toEqual(['61-65', '66-70', '71-73', '74-79', '80-90']);
    });

    it('keeps even groups through a flat soft pity', () => {
        const histogram = pityHistogram([], { hard: 90, soft: 71, base: 0.0099, plateau: 0.1959 });

        expect(ranges(histogram).slice(-5)).toEqual(['66-70', '71-75', '76-80', '81-85', '86-90']);
    });

    it('compares the soft pity share with the odds', () => {
        const { soft } = pityHistogram([top(10), top(80)], { hard: 90, soft: 74 });

        expect(soft.pity).toBe(74);
        expect(soft.share).toBe(0.5);
        expect(soft.expected).toBeGreaterThan(0.5);
        expect(soft.expected).toBeLessThan(0.7);
    });

    it('uses wider buckets for long pity and skips soft pity without data', () => {
        const histogram = pityHistogram([], { hard: 50 });

        expect(ranges(histogram).slice(0, 2)).toEqual(['1-3', '4-6']);
        expect(ranges(histogram).at(-1)).toBe('49-50');
        expect(histogram.soft).toBeNull();
    });

    it('writes period ranges with the year once unless it changes', () => {
        expect(periodRange('2025-07-30', '2025-09-09')).toBe('Jul 30 – Sep 9, 2025');
        expect(periodRange('2025-12-03', '2026-01-13')).toBe('Dec 3, 2025 – Jan 13, 2026');
        expect(periodRange('2026-11-12', null)).toBe('Nov 12, 2026 – now');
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

    it('scores luck against the chance the 50:50 had at the time', () => {
        const rules = new Map([['character', { hard: 10, rateUp: '50:50' }]]);
        const [plain] = luckSeries([top(5)], rules);
        const [forced] = luckSeries([top(5, { kind: 'won', winChance: 1 })], rules);
        const [even] = luckSeries([top(5, { kind: 'won', winChance: null })], rules);

        expect(forced.value).toBe(plain.value);
        expect(even.value).toBeGreaterThan(plain.value);
    });

    it('weighs NTE arc results by the pulls a loss costs at that featured pity', () => {
        const rules = new Map([
            ['character', { hard: 60, featuredHard: 80, base: 0.03, rateUp: '25:75', guarantee: false }],
        ]);
        const swing = (featuredPity) => {
            const [won] = luckSeries([top(5, { kind: 'won', featuredPity })], rules);
            const [lost] = luckSeries([top(5, { kind: 'lost', featuredPity })], rules);

            return won.value - lost.value;
        };

        expect(swing(5)).toBeCloseTo(56.9, 1);
        expect(swing(75)).toBeCloseTo(4.9, 1);
    });

    it('skips guaranteed pulls in the coin record', () => {
        const record = coinRecord([top(1, { kind: 'lost' }), top(1, { kind: 'guaranteed' }), top(1, { kind: 'won' })]);

        expect(record).toMatchObject({ flips: [false, true], won: 1, lost: 1, rate: 0.5 });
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

describe('cosmeticCollection', () => {
    const neverness = PULL_ADAPTERS['Neverness To Everness'];
    const item = (itemId, name, itemType = 'cosmetic') => ({ itemId, name, itemType });

    it('groups cosmetics by character, newest first', () => {
        const pulls = [
            item('Fashion_Glide_1036', 'Scarlet Sash'),
            item('Fashion_Glide_1036', 'Scarlet Sash'),
            item('1036', 'Zankou', 'character'),
            item('Fashion_character_1072_01', 'Surfing Among Stars'),
            item('Fashion_Glide_1072', 'Sheepcopter'),
        ];

        const [linko, zankou] = cosmeticCollection(neverness, pulls, [...pulls, item('1072', 'Linko', 'character')]);

        expect(linko.name).toBe('Linko');
        expect(linko.slots.map((slot) => [slot.id, slot.count])).toEqual([
            ['glider', 1],
            ['livery', 0],
            ['outfit', 1],
        ]);
        expect(zankou).toMatchObject({
            name: 'Zankou',
            slots: [{ id: 'glider', count: 2, names: ['Scarlet Sash'] }, {}, {}],
        });
    });

    it('is empty for games without cosmetics', () => {
        expect(cosmeticCollection(genshin, [item('Fashion_Glide_1036', 'Scarlet Sash')])).toEqual([]);
    });
});

const topOf = (kind, pity, bannerId = 'character') => ({ id: String(++nextId), kind, pity, bannerId });

describe('mergeLosses', () => {
    it('groups losses with the win or guaranteed that ends them and adds up their pity', () => {
        const tops = [topOf('lost', 75), topOf('guaranteed', 19), topOf('won', 60)];
        const items = mergeLosses(tops);

        expect(items.map((item) => item.pull.id)).toEqual([tops[1].id, tops[2].id]);
        expect(items[0].losses).toEqual([tops[0]]);
        expect(items[0].pity).toBe(94);
        expect(items[1].losses).toEqual([]);
    });

    it('never merges two guaranteeds together', () => {
        const tops = [topOf('lost', 80), topOf('guaranteed', 70), topOf('guaranteed', 60)];

        expect(mergeLosses(tops).map((item) => item.losses.length)).toEqual([1, 0]);
    });

    it('merges each banner on its own and keeps unresolved losses apart', () => {
        const tops = [
            topOf('lost', 70, 'character'),
            topOf('won', 40, 'weapon'),
            topOf('guaranteed', 30, 'character'),
            topOf('lost', 80, 'character'),
        ];
        const items = mergeLosses(tops);

        expect(items.map((item) => item.pull.id)).toEqual([tops[1].id, tops[2].id, tops[3].id]);
        expect(items[1].pity).toBe(100);
        expect(items[2].losses).toEqual([]);
    });
});

describe('mergeLuck', () => {
    const line = (start, points) => ({ start, points: points.map(([time, value]) => ({ time, value })) });

    it('adds up each account step by step in time order', () => {
        const merged = mergeLuck([
            line(5, [
                [10, 2],
                [30, -1],
            ]),
            line(8, [
                [20, 4],
                [40, 6],
            ]),
        ]);

        expect(merged.points).toEqual([
            { time: 10, value: 2 },
            { time: 20, value: 6 },
            { time: 30, value: 3 },
            { time: 40, value: 5 },
        ]);
    });

    it('starts at the earliest account', () => {
        expect(mergeLuck([line(50, [[60, 1]]), line(20, [[70, 1]])]).start).toBe(20);
    });

    it('ends at the sum of every account', () => {
        const lines = [
            line(0, [
                [1, 3],
                [5, 1],
            ]),
            line(0, [[2, -4]]),
            line(0, [
                [3, 2],
                [4, 7],
            ]),
        ];

        expect(mergeLuck(lines).points.at(-1).value).toBe(1 - 4 + 7);
    });

    it('leaves a single account as it is', () => {
        const single = line(0, [
            [1, 2],
            [2, -1],
        ]);

        expect(mergeLuck([single])).toEqual(single);
    });
});

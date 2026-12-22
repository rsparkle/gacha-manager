import { describe, expect, it } from 'vitest';
import { PULL_ADAPTERS } from '../../../src/shared/pulls/index.js';
import { averagePity, bannerStats } from '../../../src/shared/pulls/pity.js';
import {
    expectedPity,
    featuredChanceAt,
    lossCost,
    meanPity,
    pityOdds,
    rateAt,
} from '../../../src/shared/pulls/odds.js';
import { averagePulls, planCurve } from '../../../src/shared/pulls/planner.js';
import { luckSeries, mergeLosses, pityHistogram, pityTrail } from '../../../src/shared/pulls/insights.js';

const adapter = PULL_ADAPTERS['Silver Palace'];
const bannerOf = (id) => adapter.banners.find((banner) => banner.id === id);
const character = bannerOf('limitedCharacter').pity.top;
const motive = bannerOf('limitedMotive').pity.top;
const standard = bannerOf('standardCharacter').pity.top;

function simulate(rule, count) {
    let seed = 1;
    const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;

        return seed / 4294967296;
    };
    const tops = [];
    let featuredPity = 0;

    for (let i = 0; i < count; i++) {
        featuredPity++;

        const rate = rateAt(rule, featuredPity);
        const roll = random();

        if (roll >= rate + rule.offRate) continue;

        const won = roll < rate;

        tops.push({ bannerId: 'x', kind: won ? 'won' : 'lost', pity: featuredPity, featuredPity, keepsPity: !won });
        if (won) featuredPity = 0;
    }

    return tops;
}

describe('Silver Palace rates', () => {
    it('starts ramping at 66 and reaches the official rate one pull before the guarantee', () => {
        for (const [rule, base, peak] of [
            [character, 0.004, 0.3],
            [motive, 0.004, 0.144],
            [standard, 0.008, 0.358],
        ]) {
            expect(rateAt(rule, 65)).toBe(base);
            expect(rateAt(rule, 66)).toBeGreaterThan(base);
            expect(rateAt(rule, rule.hard - 1)).toBeCloseTo(peak, 10);
            expect(rateAt(rule, rule.hard)).toBe(1);
        }

        expect(rateAt(character, 89)).toBeCloseTo(0.1, 10);
        expect(rateAt(character, 90)).toBeCloseTo(0.12, 10);
    });

    it('matches the official overall rates', () => {
        const overall = (rule) => 100 / meanPity(pityOdds(rule));

        expect(overall(character)).toBeCloseTo(1.406, 3);
        expect(overall(motive)).toBeCloseTo(1.528, 3);
        expect(overall(standard)).toBeCloseTo(1.813, 3);
    });

    it('favours the limited one more as the ramp climbs', () => {
        expect(featuredChanceAt(character, 1)).toBeCloseTo(0.5, 10);
        expect(featuredChanceAt(character, 99)).toBeGreaterThan(0.98);
        expect(featuredChanceAt(character, 100)).toBe(1);
    });

    it('expects the average a simulation gives', () => {
        for (const rule of [character, motive]) {
            const average = averagePity(simulate(rule, 1000000));

            expect(Math.abs(expectedPity(rule) - average)).toBeLessThan(0.8);
        }
    });
});

describe('Silver Palace planner', () => {
    it('plans from the featured pity only', () => {
        expect(averagePulls(planCurve(character))).toBeCloseTo(meanPity(pityOdds(character)), 6);
        expect(planCurve(character, { current: 40, featured: 70 })).toEqual(planCurve(character, { featured: 70 }));
        expect(planCurve(character, { featured: 98 })).toHaveLength(3);
        expect(planCurve(character, { featured: 98 })[1]).toBeCloseTo(0.3, 10);
        expect(planCurve(character, { copies: 2 })).toHaveLength(201);
        expect(averagePulls(planCurve(motive, { copies: 3 }))).toBeCloseTo(3 * meanPity(pityOdds(motive)), 6);
    });
});

describe('Silver Palace stats', () => {
    const record = (id, name, rank) => ({
        id: String(id),
        gacha_type: '2001',
        name,
        item_type: 'Character',
        rank_type: rank,
        time: '2026-12-15 10:00:00',
    });

    it('keeps the featured pity after an off-banner 5★', () => {
        const records = Array.from({ length: 80 }, (_, i) => {
            if (i === 29) return record(i, 'Gratia', '5');

            return i === 79 ? record(i, 'Cinderella', '5') : record(i, 'Filler', '3');
        });
        const stats = bannerStats(adapter, bannerOf('limitedCharacter'), records, (item) => item.name === 'Gratia');
        const [won, lost] = stats.ranks[0].history;

        expect(lost).toMatchObject({ outcome: 'lost', pity: 30, keepsPity: true });
        expect(won).toMatchObject({ outcome: 'won', pity: 80, keepsPity: false });
        expect(won.winChance).toBeCloseTo(featuredChanceAt(character, 80), 10);
        expect(averagePity([won, lost])).toBe(80);
        expect(stats.ranks[0].featuredCurrent).toBe(0);
    });

    it('keeps counting after a loss with no limited 5★ yet', () => {
        const records = Array.from({ length: 50 }, (_, i) =>
            i === 29 ? record(i, 'Gratia', '5') : record(i, 'Filler', '3'),
        );
        const stats = bannerStats(adapter, bannerOf('limitedCharacter'), records, (item) => item.name === 'Gratia');

        expect(stats.ranks[0]).toMatchObject({ current: 50, featuredCurrent: 50 });
    });

    it("doesn't add losses to the merged pity", () => {
        const lost = { bannerId: 'x', kind: 'lost', pity: 54, keepsPity: true };
        const won = { bannerId: 'x', kind: 'won', pity: 83, keepsPity: false };

        expect(mergeLosses([lost, won])).toMatchObject([{ pity: 83, losses: [lost] }]);
    });

    it('scores luck by pity alone and averages out to zero', () => {
        const tops = simulate(character, 1000000);

        expect(lossCost(character, 40)).toBe(0);
        expect(Math.abs(luckSeries(tops, new Map([['x', character]])).at(-1).value / tops.length)).toBeLessThan(0.8);
    });

    it('leaves losses out of the luck line without changing its total', () => {
        const rules = new Map([['x', character]]);
        const lost = { bannerId: 'x', kind: 'lost', pity: 54, featuredPity: 54, keepsPity: true };
        const won = { bannerId: 'x', kind: 'won', pity: 83, featuredPity: 83, keepsPity: false };
        const points = luckSeries([lost, won, lost], rules);

        expect(points.map((point) => point.pull)).toEqual([won]);
        expect(points[0].value).toBeCloseTo(expectedPity(character) - 83, 10);
        expect(luckSeries([lost], rules)).toEqual([]);
    });

    it('keeps the trail going after a loss and leaves losses out of the soft pity share', () => {
        const lost = { rank: 'top', kind: 'lost', pity: 2, keepsPity: true };
        const won = { rank: 'top', kind: 'won', pity: 3 };

        expect(pityTrail([{ rank: null }, lost, won]).points.map((point) => point.pity)).toEqual([1, 2, 3]);

        const { buckets, soft } = pityHistogram([lost, { ...won, pity: 80 }], character);

        expect(buckets[0].pulls).toEqual([lost]);
        expect(soft.share).toBe(1);
    });
});

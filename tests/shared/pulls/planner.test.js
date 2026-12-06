import { describe, expect, it } from 'vitest';
import { expectedPity, featuredChance } from '../../../src/shared/pulls/odds.js';
import {
    averagePulls,
    chanceWith,
    combinePlans,
    planCurve,
    pullsFor,
    worstCase,
} from '../../../src/shared/pulls/planner.js';

const character = { hard: 90, soft: 74, base: 0.006, rateUp: '50:50' };
const weapon = { hard: 80, soft: 63, base: 0.007, rateUp: '75:25' };
const standard = { hard: 90, soft: 74, base: 0.006 };
const arc = { hard: 60, base: 0.03, rateUp: '25:75', guarantee: false };
const nteArc = { ...arc, featuredHard: 80 };

describe('featuredChance', () => {
    it('reads the rate-up split and treats banners without one as always featured', () => {
        expect(featuredChance(character)).toBe(0.5);
        expect(featuredChance(weapon)).toBe(0.75);
        expect(featuredChance(standard)).toBe(1);
    });

    it('prefers the true featured rate over the label', () => {
        expect(featuredChance({ ...character, featuredRate: 0.5625 })).toBe(0.5625);
    });
});

describe('worstCase', () => {
    it('adds a lost 50:50 unless guaranteed', () => {
        expect(worstCase(character, { current: 50 })).toBe(130);
        expect(worstCase(character, { current: 50, guaranteed: true })).toBe(40);
    });

    it('adds two full pities per extra copy', () => {
        expect(worstCase(character, { copies: 3 })).toBe(540);
        expect(worstCase(standard, { copies: 3 })).toBe(270);
    });

    it('caps at the pull where the rate reaches 100% when that comes before hard pity', () => {
        const steep = { ...weapon, step: 0.07 };

        expect(worstCase(steep)).toBe(154);
        expect(worstCase(steep, { current: 70, guaranteed: true })).toBe(7);
        expect(planCurve(steep)).toHaveLength(155);
    });

    it('has no cap when losing does not guarantee the next one', () => {
        expect(worstCase(arc)).toBeNull();
    });

    it('caps at the featured pity when there is one', () => {
        expect(worstCase(nteArc)).toBe(80);
        expect(worstCase(nteArc, { featured: 30, copies: 2 })).toBe(130);
    });
});

describe('planCurve', () => {
    it('averages one pity when every top is featured', () => {
        expect(averagePulls(planCurve(standard))).toBeCloseTo(expectedPity(standard), 6);
        expect(averagePulls(planCurve(character, { guaranteed: true }))).toBeCloseTo(expectedPity(character), 6);
    });

    it('averages one and a half pities on a fresh 50:50', () => {
        expect(averagePulls(planCurve(character))).toBeCloseTo(expectedPity(character) * 1.5, 6);
    });

    it('reaches certainty exactly at the worst case', () => {
        const curve = planCurve(character, { current: 50 });

        expect(curve).toHaveLength(131);
        expect(chanceWith(curve, 129)).toBeLessThan(1);
        expect(chanceWith(curve, 130)).toBe(1);
    });

    it('is certain on the next pull at hard pity when guaranteed', () => {
        expect(chanceWith(planCurve(character, { current: 89, guaranteed: true }), 1)).toBe(1);
    });

    it('stops near certainty when there is no cap', () => {
        const curve = planCurve(arc, { copies: 2 });

        expect(curve.at(-1)).toBeGreaterThanOrEqual(0.9999);
        expect(curve.at(-2)).toBeLessThan(0.9999);
    });

    it('plans for the chosen weapon when the rule has a chosen rate', () => {
        const path = { ...weapon, chosenRate: 0.375 };

        expect(averagePulls(planCurve(path))).toBeCloseTo(expectedPity(weapon) * 1.625, 6);
        expect(averagePulls(planCurve(path, { guaranteed: true }))).toBeCloseTo(expectedPity(weapon), 6);
        expect(planCurve(path)).toHaveLength(161);
    });

    it('caps losses with Capturing Radiance', () => {
        const radiant = {
            ...character,
            radiance: { start: 1, featured: [0.5, 0.5, 6 / 11, 1], afterWin: [0, 0, 1, 1] },
        };

        expect(worstCase(radiant)).toBe(180);
        expect(worstCase(radiant, { radiance: 3 })).toBe(90);
        expect(worstCase(radiant, { copies: 7 })).toBe(1080);
        expect(averagePulls(planCurve(radiant, { radiance: 3 }))).toBeCloseTo(expectedPity(character), 6);
        expect(averagePulls(planCurve(radiant))).toBeCloseTo(averagePulls(planCurve(character)), 6);
        expect(averagePulls(planCurve(radiant, { copies: 3 }))).toBeLessThan(
            averagePulls(planCurve(character, { copies: 3 })),
        );
        expect(planCurve(radiant, { copies: 7 })).toHaveLength(1081);
    });

    it('makes the first copy certain with a period guarantee and keeps a carried guarantee for the next', () => {
        const rerun = { ...character, periodGuarantee: true };

        expect(worstCase(rerun, { special: true })).toBe(90);
        expect(worstCase(rerun, { special: true, copies: 2 })).toBe(270);
        expect(worstCase(rerun, { special: true, copies: 2, guaranteed: true })).toBe(180);
        expect(averagePulls(planCurve(rerun, { special: true }))).toBeCloseTo(expectedPity(character), 6);
        expect(averagePulls(planCurve(rerun, { special: true, copies: 2, guaranteed: true }))).toBeCloseTo(
            expectedPity(character) * 2,
            6,
        );
        expect(averagePulls(planCurve(rerun))).toBeCloseTo(averagePulls(planCurve(character)), 6);
    });

    it('forces the featured item at the featured pity', () => {
        const curve = planCurve(nteArc);

        expect(curve).toHaveLength(81);
        expect(chanceWith(curve, 79)).toBeLessThan(0.5);
        expect(chanceWith(curve, 80)).toBe(1);
        expect(averagePulls(curve)).toBeCloseTo(59.4, 1);
    });

    it('starts from the current featured pity', () => {
        const curve = planCurve(nteArc, { current: 5, featured: 75 });

        expect(curve).toHaveLength(6);
        expect(chanceWith(curve, 5)).toBe(1);
    });

    it('never decreases', () => {
        const curve = planCurve(weapon, { current: 20, copies: 3 });

        expect(curve.every((value, i) => i === 0 || value >= curve[i - 1])).toBe(true);
    });
});

describe('combinePlans', () => {
    it('keeps a single plan as is', () => {
        const curve = planCurve(character, { current: 30 });

        expect(combinePlans([{ curve }])).toEqual(curve);
    });

    it('adds up the pulls of both banners', () => {
        const a = planCurve(character, { current: 30 });
        const b = planCurve(weapon, { copies: 2 });
        const combined = combinePlans([{ curve: a }, { curve: b }]);

        expect(combined).toHaveLength(a.length + b.length - 1);
        expect(combined.at(-1)).toBe(1);
        expect(averagePulls(combined)).toBeCloseTo(averagePulls(a) + averagePulls(b), 6);
        expect(chanceWith(combined, 150)).toBeLessThan(Math.min(chanceWith(a, 150), chanceWith(b, 150)));
    });

    it('spends banner-bound tickets before shared pulls', () => {
        const a = planCurve(character, { guaranteed: true });
        const b = planCurve(weapon, { guaranteed: true });
        const combined = combinePlans([
            { curve: a, free: 20 },
            { curve: b, free: 100 },
        ]);

        expect(combined).toHaveLength(71);
        expect(chanceWith(combined, 0)).toBeCloseTo(chanceWith(a, 20), 9);
        expect(chanceWith(combined, 70)).toBe(1);
    });

    it('rounds multi-only banners up to whole 10-pulls', () => {
        const curve = planCurve(nteArc);
        const stepped = combinePlans([{ curve, step: 10 }]);

        expect(chanceWith(stepped, 59)).toBe(chanceWith(curve, 50));
        expect(pullsFor(stepped, 0.5) % 10).toBe(0);
        expect(stepped.at(-1)).toBe(1);
    });

    it('never decreases', () => {
        const combined = combinePlans([
            { curve: planCurve(character, { copies: 2 }) },
            { curve: planCurve(arc), step: 10 },
        ]);

        expect(combined.every((value, i) => i === 0 || value >= combined[i - 1] - 1e-12)).toBe(true);
    });
});

describe('pullsFor', () => {
    it('finds the first pull count reaching the chance', () => {
        const curve = planCurve(character);
        const half = pullsFor(curve, 0.5);

        expect(chanceWith(curve, half)).toBeGreaterThanOrEqual(0.5);
        expect(chanceWith(curve, half - 1)).toBeLessThan(0.5);
        expect(pullsFor([0, 0.2], 0.5)).toBeNull();
    });
});

import { describe, expect, it } from 'vitest';
import { expectedPity, lossCost, pityAtOdds, pityOdds, rateAt } from '../../../src/shared/pulls/odds.js';
import { averagePulls, planCurve } from '../../../src/shared/pulls/planner.js';
import { formatChance } from '../../../src/shared/pulls/format.js';

const character = { hard: 90, soft: 74, base: 0.006 };
const nteArc = { hard: 60, featuredHard: 80, base: 0.03, rateUp: '25:75', guarantee: false };

describe('rateAt', () => {
    it('uses the base rate before soft pity and ramps to 100% at hard pity', () => {
        expect(rateAt(character, 1)).toBe(0.006);
        expect(rateAt(character, 73)).toBe(0.006);
        expect(rateAt(character, 74)).toBeGreaterThan(0.06);
        expect(rateAt(character, 90)).toBe(1);
    });

    it('uses a fixed step when the rule gives one', () => {
        const stepped = { ...character, step: 0.06 };

        expect(rateAt(stepped, 74)).toBeCloseTo(0.066);
        expect(rateAt(stepped, 89)).toBeCloseTo(0.966);
        expect(rateAt(stepped, 90)).toBe(1);
    });

    it('holds a flat plateau rate from soft pity', () => {
        const board = { hard: 90, soft: 71, base: 0.0099, plateau: 0.1959 };

        expect(rateAt(board, 70)).toBe(0.0099);
        expect(rateAt(board, 71)).toBe(0.1959);
        expect(rateAt(board, 89)).toBe(0.1959);
        expect(rateAt(board, 90)).toBe(1);
    });

    it('stays flat without soft pity', () => {
        expect(rateAt({ hard: 50 }, 49)).toBe(0.006);
        expect(rateAt({ hard: 50 }, 50)).toBe(1);
    });
});

describe('pityAtOdds', () => {
    it('finds the first pity reached less often than the given chance', () => {
        const stepped = { ...character, step: 0.06 };

        expect([0.02, 0.01, 0.003].map((chance) => pityAtOdds(stepped, chance))).toEqual([83, 84, 85]);
    });

    it('stops at hard pity', () => {
        expect(pityAtOdds({ hard: 50 }, 0.001)).toBe(50);
    });
});

describe('pityOdds', () => {
    it('gives the chance of each pity, summing to 1 by hard pity', () => {
        const odds = pityOdds(character);

        expect(odds).toHaveLength(90);
        expect(odds[0]).toBe(0.006);
        expect(odds.reduce((sum, chance) => sum + chance, 0)).toBeCloseTo(1, 10);
    });
});

describe('expectedPity', () => {
    it('lands around the known average', () => {
        expect(expectedPity(character)).toBeGreaterThan(60);
        expect(expectedPity(character)).toBeLessThan(65);
    });

    it('needs hard pity', () => {
        expect(expectedPity({})).toBeNull();
    });

    it('counts the tops forced by the featured pity', () => {
        expect(1 / expectedPity(nteArc)).toBeCloseTo(0.0419, 3);
    });
});

describe('lossCost', () => {
    it('is the expected pulls to the featured item from the featured pity after a loss', () => {
        expect(lossCost(nteArc, 0)).toBeCloseTo(averagePulls(planCurve(nteArc)), 6);
        expect(lossCost(nteArc, 5)).toBeCloseTo(56.9, 1);
        expect(lossCost(nteArc, 75)).toBeCloseTo(4.9, 1);
        expect(lossCost(nteArc, 79)).toBe(1);
    });

    it('only applies without a loss guarantee and with featured pity', () => {
        expect(lossCost(character, 5)).toBeNull();
        expect(lossCost({ ...nteArc, guarantee: true }, 5)).toBeNull();
    });
});

describe('formatChance', () => {
    it('keeps a decimal under 10% and above 99%, and only shows 100% when certain', () => {
        expect(formatChance(0.058)).toBe('5.8%');
        expect(formatChance(0.32)).toBe('32%');
        expect(formatChance(0.99504)).toBe('99.5%');
        expect(formatChance(0.9996)).toBe('99.9%');
        expect(formatChance(1)).toBe('100%');
        expect(formatChance(null)).toBe('-');
    });
});

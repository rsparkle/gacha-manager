import { describe, expect, it } from 'vitest';
import {
    bannerOdds,
    chanceWithin,
    expectedPity,
    formatChance,
    rateAt,
    softPityText,
    worstCaseText,
} from '../../../src/shared/pulls/odds.js';

const character = { hard: 90, soft: 74, base: 0.006 };
const weapon = { hard: 80, soft: 63, base: 0.007 };

describe('rateAt', () => {
    it('uses the base rate before soft pity and ramps to 100% at hard pity', () => {
        expect(rateAt(character, 1)).toBe(0.006);
        expect(rateAt(character, 73)).toBe(0.006);
        expect(rateAt(character, 74)).toBeGreaterThan(0.06);
        expect(rateAt(character, 90)).toBe(1);
    });

    it('stays flat without soft pity', () => {
        expect(rateAt({ hard: 50 }, 49)).toBe(0.006);
        expect(rateAt({ hard: 50 }, 50)).toBe(1);
    });
});

describe('chanceWithin', () => {
    it('matches the flat rate before soft pity', () => {
        expect(chanceWithin(character, 10, 10)).toBeCloseTo(1 - 0.994 ** 10);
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
});

describe('bannerOdds', () => {
    it('gives next ten, soft pity and worst case', () => {
        const odds = bannerOdds(character, 10, 160);

        expect(formatChance(odds.nextTen)).toBe('5.8%');
        expect(odds.softIn).toBe(64);
        expect(formatChance(odds.beforeSoft)).toBe('32%');
        expect([odds.worstPulls, odds.worstCost]).toEqual([80, 12800]);
    });

    it('uses the weapon base rate', () => {
        expect(formatChance(bannerOdds(weapon, 34).nextTen)).toBe('6.8%');
    });

    it('has no soft pity chance once inside it', () => {
        const odds = bannerOdds(character, 80);

        expect(odds.softIn).toBe(0);
        expect(odds.beforeSoft).toBeNull();
        expect(odds.nextTen).toBe(1);
    });

    it('is empty without hard pity', () => {
        expect(bannerOdds(null, 0)).toBeNull();
    });
});

describe('odds text', () => {
    it('describes how far soft pity is', () => {
        expect(softPityText({ softIn: null })).toBe('-');
        expect(softPityText({ softIn: 1 })).toBe('Active');
        expect(softPityText({ softIn: 12 })).toBe('12 pulls');
    });

    it('describes the worst case with or without a cost', () => {
        expect(worstCaseText({ worstPulls: 90, worstCost: null })).toBe('90 pulls');
        expect(worstCaseText({ worstPulls: 90, worstCost: 14400 })).toBe('90 pulls · 14,400');
        expect(worstCaseText({ worstPulls: 90, worstCost: 14400 }, 'Primogems')).toBe('90 pulls · 14,400 Primogems');
    });
});

import { describe, expect, it } from 'vitest';
import {
    countsCoinFlips,
    groupOf,
    holds,
    isLimited,
    mainBanner,
    sharesPity,
} from '../../../src/shared/pulls/banners.js';
import { PULL_ADAPTERS } from '../../../src/shared/pulls/index.js';

const adapter = { itemKinds: { Character: 'character', Weapon: 'weapon' } };
const character = { hard: 90, soft: 74, base: 0.006, step: 0.06, rateUp: '50:50' };
const weapon = { hard: 80, soft: 63, base: 0.007, step: 0.07, rateUp: '75:25' };

describe('banners', () => {
    it('counts limited banners, never one-time ones', () => {
        expect(isLimited({ limited: true })).toBe(true);
        expect(isLimited({ limited: true, oneTime: true })).toBe(false);
        expect(isLimited({ oneTime: true })).toBe(false);
        expect(isLimited({})).toBe(false);
    });

    it('lets banners with both groups hold either', () => {
        expect(holds({ group: 'both' }, 'character')).toBe(true);
        expect(holds({ group: 'both' }, 'weapon')).toBe(true);
        expect(holds({ group: 'weapon' }, 'character')).toBe(false);
        expect(holds({ group: 'other' }, 'weapon')).toBe(false);
    });

    it('splits banners with both groups by item type', () => {
        const both = { group: 'both' };

        expect(groupOf(both, { itemType: 'Character' }, adapter)).toBe('character');
        expect(groupOf(both, { itemType: 'Weapon' }, adapter)).toBe('weapon');
        expect(groupOf(both, {}, adapter)).toBe('character');
        expect(groupOf({ group: 'weapon' }, { itemType: 'Character' }, adapter)).toBe('weapon');
    });

    it('judges coin flips only on rate-up banners that allow them', () => {
        expect(countsCoinFlips({ rule: character })).toBe(true);
        expect(countsCoinFlips({ pity: { top: character } })).toBe(true);
        expect(countsCoinFlips({ rule: character, coinFlips: false })).toBe(false);
        expect(countsCoinFlips({ rule: { hard: 90 } })).toBe(false);
    });

    it('finds the main banner of a group and compares pity with it', () => {
        const banners = [
            { id: 'collab', group: 'character', rule: character },
            { id: 'event', group: 'character', main: true, rule: character },
            { id: 'weapons', group: 'weapon', main: true, rule: weapon },
            { id: 'chronicled', group: 'both', rule: { ...character, rateUp: '50:50' } },
        ];
        const main = mainBanner(banners, 'weapon');

        expect(mainBanner(banners, 'character').id).toBe('event');
        expect(main.id).toBe('weapons');
        expect(sharesPity(banners[3], main)).toBe(false);
        expect(sharesPity(banners[0], mainBanner(banners, 'character'))).toBe(true);
    });

    it('gives every game one main character banner and one main weapon banner', () => {
        for (const [name, game] of Object.entries(PULL_ADAPTERS)) {
            for (const group of ['character', 'weapon']) {
                const mains = game.banners.filter((banner) => banner.main && banner.group === group);

                expect(mains, `${name} ${group}`).toHaveLength(1);
                expect(isLimited(mains[0]), `${name} ${group}`).toBe(true);
            }
        }
    });

    it('gives every banner a known group', () => {
        for (const game of Object.values(PULL_ADAPTERS)) {
            for (const banner of game.banners) {
                expect(['character', 'weapon', 'both', 'other'], banner.id).toContain(banner.group);
            }
        }
    });
});

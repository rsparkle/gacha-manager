import { describe, expect, it } from 'vitest';
import { badgeGuide, earnBadges } from '../../../src/shared/pulls/badges.js';

const rule = { hard: 90, soft: 74, base: 0.006, step: 0.06, rateUp: '50:50' };
const banners = [
    { id: 'character', group: 'character', limited: true, rule },
    { id: 'weapon', group: 'weapon', limited: true, rule: { hard: 80, soft: 63 } },
    { id: 'standard', group: 'both', rule: { hard: 90, soft: 74 } },
];
const periods = { kind: 'patch', list: [{ label: '1.0' }, { label: '1.1' }, { label: '1.2' }, { label: '1.3' }] };

const filler = (count, time = '2026-01-01 12:00:00', period = 0) =>
    Array.from({ length: count }, () => ({ bannerId: 'character', rank: null, time, period }));

const top = (name, pity, kind, time = '2026-01-01 12:00:00', period = 0) => ({
    bannerId: 'character',
    rank: 'top',
    name,
    pity,
    kind,
    time,
    period,
});

const badgesOf = (pulls) =>
    Object.fromEntries(earnBadges({ pulls, banners, periods, now: Date.parse('2026-02-01') }).map((b) => [b.id, b]));

describe('badgeGuide', () => {
    it('groups every badge by what it counts', () => {
        const guide = badgeGuide({ banners, periods });
        const badges = Object.fromEntries(guide.flatMap((group) => group.badges.map((b) => [b.id, b])));
        const labels = (id) => badges[id].tiers.map((tier) => tier?.label ?? null);

        expect(guide.map((group) => group.id)).toEqual(['featured', 'lost', 'tops', 'pulls']);
        expect(guide.find((group) => group.id === 'tops').title).toBe('Limited 5★');
        expect(Object.keys(badges)).toHaveLength(earnBadges({ pulls: [], banners, periods }).length);
        expect(badges['first-try'].hint).toBe('5★ at pity');
        expect(labels('first-try')).toEqual(['3', '2', '1']);
        expect(labels('rock-bottom')).toEqual(['83', '84', '85+']);
        expect(badges['early-bird'].hint).toBe('Total 5★ at pity 1-30');
        expect(labels('double-gold')).toEqual([null, '2', '3']);
        expect(badges.saver.hint).toBe('Patches skipped in a row');
        expect(labels('thousand-club')).toEqual(['1,000', '5,000', '10,000']);
    });

    it('hides 50:50 badges and empty groups when no banner can be lost', () => {
        const noCoin = banners.map((banner) => ({ ...banner, rule: { hard: banner.rule.hard } }));
        const guide = badgeGuide({ banners: noCoin, periods });
        const ids = guide.flatMap((group) => group.badges.map((b) => b.id));
        const earned = earnBadges({ pulls: [], banners: noCoin, periods }).map((b) => b.id);

        expect(guide.map((group) => group.id)).toEqual(['featured', 'tops', 'pulls']);
        expect(ids).not.toContain('lucky-coin');
        expect(ids).not.toContain('cursed-coin');
        expect(ids).not.toContain('deja-vu');
        expect([...earned].sort()).toEqual([...ids].sort());
    });

    it('marks each tier with the rarity it earns', () => {
        const guide = badgeGuide({ banners, periods });
        const doubleGold = guide.flatMap((group) => group.badges).find((b) => b.id === 'double-gold');

        expect(doubleGold.tiers.map((tier) => tier?.rarity ?? null)).toEqual([null, 4, 5]);
    });
});

describe('earnBadges', () => {
    it('leaves details empty for badges not earned yet', () => {
        const badges = badgesOf([0, 1, 2, 3].flatMap((period) => filler(1, undefined, period)));

        expect(badges['double-gold']).toMatchObject({ earned: false, level: 0, rarity: 0, detail: null, pull: null });
        expect(badges['first-try'].title).toBe('Third try');
        expect(badges['night-owl']).toBeUndefined();
        expect(Object.values(badges).every((badge) => !badge.earned)).toBe(true);
    });

    it('evolves first try from third to first try', () => {
        expect(badgesOf([top('Keqing', 4, 'won')])['first-try'].earned).toBe(false);
        expect(badgesOf([top('Keqing', 3, 'won')])['first-try']).toMatchObject({
            title: 'Third try',
            level: 1,
            rarity: 3,
            detail: 'Keqing at pity 3',
        });
        expect(badgesOf([top('Qiqi', 1, 'lost')])['first-try'].earned).toBe(false);
        expect(badgesOf([top('Mona', 2, 'guaranteed'), top('Keqing', 3, 'won')])['first-try']).toMatchObject({
            title: 'Second try',
            level: 2,
            rarity: 4,
            detail: 'Mona at pity 2',
        });
        expect(badgesOf([top('Nahida', 1, 'won'), top('Mona', 2, 'guaranteed')])['first-try']).toMatchObject({
            title: 'First try',
            level: 3,
            rarity: 5,
            detail: 'Nahida at pity 1',
        });
    });

    it('earns luck badges naming the latest pull', () => {
        const badges = badgesOf([top('Nahida', 1, 'won'), top('Furina', 1, 'won'), top('Xiao', 12, 'won')]);

        expect(badges['first-try']).toMatchObject({ level: 3, detail: 'Furina at pity 1' });
        expect(badges['early-bird']).toMatchObject({ level: 1, rarity: 3, detail: '3x 5★ at pity 1-30' });
        expect(badges['double-gold']).toMatchObject({ earned: true, level: 2, rarity: 5 });
    });

    it('leaves lost 50:50s out of positive pity badges', () => {
        const badges = badgesOf([top('Qiqi', 2, 'lost'), top('Diluc', 12, 'lost'), top('Jean', 88, 'lost')]);

        expect(badges['first-try'].earned).toBe(false);
        expect(badges['early-bird'].earned).toBe(false);
        expect(badges['rock-bottom'].earned).toBe(false);
    });

    it('leaves weapon banners out of badges that name items', () => {
        const weapon = (pity, kind = 'won') => ({ ...top('Aqua Simulacra', pity, kind), bannerId: 'weapon' });
        const badges = badgesOf([weapon(1), weapon(10), weapon(75, 'lost'), weapon(75, 'lost'), weapon(75, 'lost')]);

        expect(badges['first-try'].earned).toBe(false);
        expect(badges['early-bird'].earned).toBe(false);
        expect(badges['deja-vu'].earned).toBe(false);
        expect(badges['rock-bottom'].earned).toBe(false);
    });

    it('ignores standard banner pulls', () => {
        const standard = { ...top('Bronya', 1, null), bannerId: 'standard' };
        const badges = badgesOf([top('Cyrene', 18, 'won'), standard]);

        expect(badges['early-bird']).toMatchObject({ detail: '1x 5★ at pity 1-30' });
        expect(badges['first-try'].earned).toBe(false);
        expect(badgesOf([standard])['early-bird'].earned).toBe(false);
        expect(
            badgesOf([...filler(1200, '2023-06-01 12:00:00')].map((pull) => ({ ...pull, bannerId: 'standard' }))),
        ).toMatchObject({
            'thousand-club': { earned: false },
            veteran: { earned: false },
            'big-day': { earned: false },
        });
    });

    it('counts only lost 50:50s for déjà vu', () => {
        const standard = (name) => ({ ...top(name, 80, null), bannerId: 'standard' });

        expect(badgesOf([standard('Qiqi'), standard('Qiqi'), standard('Qiqi')])['deja-vu'].earned).toBe(false);
        expect(
            badgesOf([top('Furina', 80, 'won'), top('Furina', 80, 'won'), top('Furina', 80, 'guaranteed')])['deja-vu']
                .earned,
        ).toBe(false);
        expect(
            badgesOf([standard('Qiqi'), top('Qiqi', 80, 'lost'), top('Qiqi', 80, 'lost'), top('Qiqi', 80, 'lost')])[
                'deja-vu'
            ],
        ).toMatchObject({ earned: true, detail: '3x Qiqi' });
    });

    it('counts only featured units for collector', () => {
        const featured = Array.from({ length: 10 }, (_, index) => top(`Unit ${index}`, 80, 'won'));

        expect(badgesOf(featured).collector).toMatchObject({ earned: true });
        expect(badgesOf([...featured.slice(1), top('Qiqi', 80, 'lost')]).collector.earned).toBe(false);
    });

    it('earns coin streaks and rock bottom', () => {
        const badges = badgesOf([
            top('Diluc', 85, 'lost'),
            top('Qiqi', 90, 'lost'),
            top('Jean', 76, 'lost'),
            top('Mona', 80, 'lost'),
            top('Keqing', 82, 'lost'),
            top('Tighnari', 87, 'lost'),
            top('Furina', 86, 'guaranteed'),
        ]);

        expect(badges['cursed-coin']).toMatchObject({ earned: true });
        expect(badges['lucky-coin'].earned).toBe(false);
        expect(badges['rock-bottom']).toMatchObject({ level: 3, rarity: 5, detail: 'Furina at pity 86' });
        expect(badges['gold-rush']).toMatchObject({ level: 3, rarity: 5, detail: '7x 5★ in 1.0' });
    });

    it('tiers rock bottom by the odds of reaching the pity', () => {
        expect(badgesOf([top('Furina', 83, 'won')])['rock-bottom'].level).toBe(1);
        expect(badgesOf([top('Furina', 84, 'won')])['rock-bottom'].level).toBe(2);
        expect(badgesOf([top('Furina', 85, 'won')])['rock-bottom'].level).toBe(3);
        expect(badgesOf([top('Furina', 82, 'won')])['rock-bottom'].level).toBe(0);
    });

    it('moves rock bottom tiers with a flat plateau curve', () => {
        const board = { hard: 90, soft: 71, base: 0.0099, plateau: 0.1959 };
        const plateau = [{ id: 'character', group: 'character', limited: true, rule: board }];
        const guide = badgeGuide({ banners: plateau, periods }).flatMap((group) => group.badges);
        const earned = (pity) =>
            earnBadges({ pulls: [top('Mint', pity, 'won')], banners: plateau, periods }).find(
                (badge) => badge.id === 'rock-bottom',
            ).level;

        expect(guide.find((badge) => badge.id === 'rock-bottom').tiers.map((tier) => tier.label)).toEqual([
            '86',
            '89',
            '90',
        ]);
        expect([earned(85), earned(86), earned(89), earned(90)]).toEqual([0, 1, 2, 3]);
    });

    it('earns saver for empty patches between pulls', () => {
        const badges = badgesOf([...filler(1, undefined, 0), ...filler(1, undefined, 3)]);

        expect(badges.saver).toMatchObject({ earned: true, detail: 'Skipped 2 patches' });
    });

    it('earns volume badges', () => {
        const badges = badgesOf(filler(1200, '2023-06-01 12:00:00'));

        expect(badges['big-day']).toMatchObject({ level: 3 });
        expect(badges['thousand-club']).toMatchObject({ level: 1 });
        expect(badges.veteran).toMatchObject({ earned: true, detail: 'Pulling since Jun 2023' });
    });
});

describe('glow-up', () => {
    const cosmeticOf = (pull) => pull.itemType === 'cosmetic';
    const cosmetic = (bannerId) => ({
        bannerId,
        itemType: 'cosmetic',
        rank: null,
        time: '2026-01-01 12:00:00',
        period: 0,
    });

    it('only shows up for games with cosmetics', () => {
        const ids = (options) =>
            badgeGuide({ banners, periods, ...options }).flatMap((group) => group.badges.map((b) => b.id));

        expect(ids({})).not.toContain('glow-up');
        expect(ids({ cosmeticOf })).toContain('glow-up');
        expect(earnBadges({ pulls: [], banners, periods }).map((b) => b.id)).not.toContain('glow-up');
    });

    it('counts cosmetics pulled on any banner', () => {
        const pulls = [
            ...Array.from({ length: 20 }, () => cosmetic('character')),
            ...Array.from({ length: 6 }, () => cosmetic('standard')),
            ...filler(20),
        ];
        const badge = earnBadges({ pulls, banners, periods, cosmeticOf }).find((b) => b.id === 'glow-up');

        expect(badge).toMatchObject({ level: 2, detail: '26x cosmetics' });
    });
});

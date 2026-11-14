import { describe, expect, it } from 'vitest';
import { earnBadges } from '../../../src/shared/pulls/badges.js';

const rule = { hard: 90, soft: 74, rateUp: '50:50' };
const banners = [
    { id: 'character', characters: true, rule },
    { id: 'weapon', rule: { hard: 80, soft: 63 } },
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

describe('earnBadges', () => {
    it('describes the goal of badges not earned yet', () => {
        const badges = badgesOf([0, 1, 2, 3].flatMap((period) => filler(1, undefined, period)));

        expect(badges['double-gold']).toMatchObject({
            earned: false,
            level: 0,
            token: '2',
            detail: 'Two 5★ in one ten-pull',
            next: 'Two 5★ in one ten-pull',
        });
        expect(badges['rock-bottom']).toMatchObject({ token: '84', detail: 'A 5★ at pity 84+', tiers: 3 });
        expect(badges['first-try']).toMatchObject({ title: 'Quick draw', detail: 'A 5★ at pity 5 or lower' });
        expect(badges['night-owl']).toBeUndefined();
        expect(Object.values(badges).every((badge) => !badge.earned)).toBe(true);
    });

    it('evolves first try from quick draw to repeated pity 1', () => {
        expect(badgesOf([top('Keqing', 4, 'won')])['first-try']).toMatchObject({
            title: 'Quick draw',
            level: 1,
            rarity: 3,
            detail: 'Keqing at pity 4',
            next: 'A 5★ at pity 1',
        });
        expect(badgesOf([top('Nahida', 1, 'won')])['first-try']).toMatchObject({
            title: 'First try',
            level: 2,
            rarity: 4,
            detail: 'Nahida at pity 1',
            next: 'Five 5★ at pity 1',
        });
    });

    it('earns luck badges naming the latest pull', () => {
        const badges = badgesOf([top('Nahida', 1, 'won'), top('Furina', 1, 'won')]);

        expect(badges['first-try']).toMatchObject({ level: 2, rarity: 4, token: 'x2', detail: 'Furina at pity 1' });
        expect(badges['early-bird']).toMatchObject({ level: 1, rarity: 3, token: '2', detail: 'Pity 1 for Furina' });
        expect(badges['double-gold']).toMatchObject({ earned: true, level: 1, rarity: 4, token: '2' });
    });

    it('names a non-standard banner pull in early bird when there is one', () => {
        const standard = { ...top('Bronya', 14, null), bannerId: 'standard' };
        const badges = badgesOf([top('Cyrene', 18, 'won'), standard]);

        expect(badges['early-bird']).toMatchObject({ token: '2', detail: 'Pity 18 for Cyrene' });
        expect(badgesOf([standard])['early-bird'].detail).toBe('Pity 14 for Bronya');
    });

    it('leaves standard units out of déjà vu', () => {
        const standard = (name) => ({ ...top(name, 80, null), bannerId: 'standard' });

        expect(badgesOf([standard('Qiqi'), standard('Qiqi'), standard('Qiqi')])['deja-vu'].earned).toBe(false);
        expect(
            badgesOf([standard('Qiqi'), top('Qiqi', 80, 'lost'), top('Qiqi', 80, 'lost'), top('Qiqi', 80, 'lost')])[
                'deja-vu'
            ],
        ).toMatchObject({ earned: true, token: 'x3' });
    });

    it('earns coin streaks and climbs', () => {
        const badges = badgesOf([
            top('Diluc', 85, 'lost'),
            top('Qiqi', 90, 'lost'),
            top('Jean', 76, 'lost'),
            top('Mona', 80, 'lost'),
            top('Keqing', 82, 'lost'),
            top('Tighnari', 87, 'lost'),
        ]);

        expect(badges['cursed-coin']).toMatchObject({ earned: true, token: 'x6' });
        expect(badges['lucky-coin'].earned).toBe(false);
        expect(badges['long-climb'].earned).toBe(false);
        expect(badges['rock-bottom']).toMatchObject({ level: 3, rarity: 5, detail: 'Tighnari at pity 87', next: null });
        expect(badges['gold-rush']).toMatchObject({ level: 2, rarity: 4, token: '6', detail: '6 5★ in 1.0' });
    });

    it('tiers rock bottom by pity 84, 85 and 86', () => {
        expect(badgesOf([top('Diluc', 84, 'lost')])['rock-bottom'].level).toBe(1);
        expect(badgesOf([top('Diluc', 85, 'lost')])['rock-bottom'].level).toBe(2);
        expect(badgesOf([top('Diluc', 83, 'lost')])['rock-bottom'].level).toBe(0);
        expect(badgesOf([top('Diluc', 84, 'lost')])['long-climb'].earned).toBe(false);
    });

    it('only counts character banners for the long climb', () => {
        const weapon = { ...top('Aqua Simulacra', 72, 'won'), bannerId: 'weapon' };
        const standard = { ...top('Keqing', 81, null), bannerId: 'standard' };

        expect(badgesOf([weapon, standard])['long-climb']).toMatchObject({
            earned: false,
            detail: 'A character banner pull at pity 80-83',
        });
        expect(badgesOf([weapon, standard, top('Diluc', 81, 'lost')])['long-climb'].earned).toBe(false);
        expect(badgesOf([top('Yunli', 81, 'won'), top('Diluc', 82, 'lost')])['long-climb'].detail).toBe(
            'Pity 81 for Yunli',
        );
    });

    it('earns saver for empty patches between pulls', () => {
        const badges = badgesOf([...filler(1, undefined, 0), ...filler(1, undefined, 3)]);

        expect(badges.saver).toMatchObject({ earned: true, detail: 'Skipped 2 patches' });
    });

    it('earns volume badges', () => {
        const badges = badgesOf(filler(1200, '2023-06-01 12:00:00'));

        expect(badges['big-day']).toMatchObject({ level: 3, token: '1200' });
        expect(badges.thousand).toMatchObject({ level: 1, token: '1.2k', next: '5,000 pulls' });
        expect(badges.veteran).toMatchObject({ earned: true, token: '2y', detail: 'Pulling since Jun 2023' });
    });
});

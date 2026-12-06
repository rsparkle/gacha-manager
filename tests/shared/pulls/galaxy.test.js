import { beforeEach, describe, expect, it } from 'vitest';
import {
    GALAXY_TRAITS,
    cometPity,
    galaxyYears,
    luckRank,
    pitySpread,
    seededRandom,
    traitGuide,
} from '../../../src/shared/pulls/galaxy.js';

const RULE = { hard: 90, soft: 74, base: 0.006, step: 0.06, rateUp: '50:50' };
const WEAPON_RULE = { hard: 80, soft: 63, base: 0.007, step: 0.07, rateUp: '75:25' };
const weaponOr = (pull) => (pull.bannerId === 'weapon' ? WEAPON_RULE : RULE);

const PERIODS = [
    { label: '5.2', start: '2024-11-20' },
    { label: '5.3', start: '2025-01-01' },
    { label: '5.4', start: '2025-02-12' },
    { label: '5.5', start: '2025-03-26' },
];

let nextId;

beforeEach(() => {
    nextId = 0;
});

const low = (period = 1, time = '2025-01-05 10:00:00') => ({
    id: String(++nextId),
    name: 'Filler',
    itemType: 'Weapon',
    time,
    period,
    rank: null,
    pity: null,
    kind: null,
});

const top = (name, pity, kind = 'won', period = 1, time = '2025-01-05 10:00:00') => ({
    ...low(period, time),
    name,
    itemType: 'Character',
    rank: 'top',
    pity,
    kind,
});

const fill = (count, period = 1, time) => Array.from({ length: count }, () => low(period, time));

const isCharacter = (pull) => pull.itemType === 'Character';

const model = (pulls, options = {}) =>
    galaxyYears(pulls, { ruleOf: () => RULE, periods: PERIODS, isCharacter, ...options }).find(
        (year) => year.year === 2025,
    );

const everyPatch = () => [...fill(1, 1), ...fill(1, 2), ...fill(1, 3)];

describe('galaxyYears', () => {
    it('makes one model per calendar year, oldest first', () => {
        const years = galaxyYears([...fill(2, 0, '2024-12-01 00:00:00'), ...fill(3, 1, '2025-01-02 00:00:00')], {
            ruleOf: () => RULE,
            periods: PERIODS,
        });

        expect(years.map((year) => [year.year, year.count])).toEqual([
            [2024, 2],
            [2025, 3],
        ]);
    });

    it('lays pulls from the core out to the rim', () => {
        const { geometry } = model(fill(200));

        expect(geometry.at(-1).r).toBeGreaterThan(0.9);
        expect(geometry[0].r).toBeLessThan(0.2);
        expect(geometry[0].r).toBeLessThan(geometry.at(-1).r);
    });

    it('pairs 5★ within 20 pulls into binaries without reusing a star', () => {
        const pulls = [top('A', 50), ...fill(19), top('B', 20), ...fill(5), top('C', 6), ...fill(30), top('D', 31)];
        const { traits } = model(pulls);

        expect(traits.binary.items.map(([a, b]) => [a.pull.name, b.pull.name])).toEqual([['A', 'B']]);
        expect(traits.binary.detail).toBe('A & B, 20 pulls apart');
    });

    it('skips binaries more than 20 pulls apart', () => {
        expect(model([top('A', 50), ...fill(20), top('B', 21)]).traits.binary).toBeUndefined();
    });

    it('marks 5★ at pity 10 or lower as supernovas', () => {
        const { traits } = model([top('A', 10), ...fill(40), top('B', 11)]);

        expect(traits.nova.items.map((entry) => entry.pull.name)).toEqual(['A']);
    });

    it('lights the golden core when the year ranks in the top half by the odds', () => {
        const lucky = model([top('A', 20, 'won'), ...fill(30), top('B', 30, 'won')]);

        expect(lucky.pct).toBeGreaterThanOrEqual(0.5);
        expect(lucky.traits.core.detail).toBe(luckRank(lucky.pct));
    });

    it('leaves the golden core dark when the year ranks in the bottom half', () => {
        const unlucky = model([top('A', 85, 'lost'), ...fill(30), top('B', 88, 'guaranteed')]);

        expect(unlucky.pct).toBeLessThan(0.5);
        expect(unlucky.traits.core).toBeUndefined();
    });

    it('adds a nebula for every patch of the year with no pulls', () => {
        const { traits } = model([...fill(3, 1), ...fill(2, 3)]);

        expect(traits.nebula.items.map((period) => period.label)).toEqual(['5.4']);
        expect(traits.nebula.detail).toBe('Saved through 5.4');
        expect(traits.aurora).toBeUndefined();
    });

    it('ignores patches before the first pull and the running patch without pulls', () => {
        const { traits } = model([...fill(2, 1), ...fill(2, 2)]);

        expect(traits.nebula).toBeUndefined();
        expect(traits.aurora.detail).toBe('Pulled in all 2 patches');
    });

    it('lights an aurora when every patch of the year has a pull', () => {
        expect(model(everyPatch()).traits.aurora.detail).toBe('Pulled in all 3 patches');
    });

    it('needs 3 lost 50:50s in a row for a storm, ignoring guaranteed pulls', () => {
        const pulls = [
            top('A', 70, 'lost'),
            top('X', 70, 'guaranteed'),
            top('B', 70, 'lost'),
            top('Y', 70, 'guaranteed'),
            top('C', 70, 'lost'),
        ];

        expect(model(pulls).traits.storm.detail).toBe('3 losses in a row: A, B, C');
        expect(model(pulls.slice(0, 3)).traits.storm).toBeUndefined();
        expect(model([top('A', 70, 'lost'), top('B', 70, 'won'), top('C', 70, 'lost')]).traits.storm).toBeUndefined();
    });

    it('draws a constellation when a 5★ character reaches its 7th copy that year', () => {
        const older = Array.from({ length: 5 }, () => top('Mona', 80, 'lost', 0, '2024-12-01 00:00:00'));
        const pulls = [...older, top('Mona', 80, 'lost'), ...fill(30), top('Mona', 80, 'lost')];
        const { traits } = model(pulls, { copySymbol: 'C' });

        expect(traits.cons.items).toHaveLength(1);
        expect(traits.cons.items[0].items).toHaveLength(2);
        expect(traits.cons.detail).toBe('Mona reached C6');
    });

    it('links copies of limited characters below C6, leaving out standard ones', () => {
        const pulls = [top('Mona', 80, 'lost'), top('Nahida', 70), top('Mona', 80, 'lost'), top('Nahida', 60)];
        const { links } = model(pulls, { isStandard: (pull) => pull.name === 'Mona' });

        expect(links.map((items) => items.map((entry) => entry.pull.id))).toEqual([[pulls[1].id, pulls[3].id]]);
    });

    it('skips constellations for standard characters', () => {
        const pulls = Array.from({ length: 7 }, () => top('Qiqi', 80, 'lost'));

        expect(model(pulls, { isStandard: (pull) => pull.name === 'Qiqi' }).traits.cons).toBeUndefined();
    });

    it('ends the constellation at the 7th copy', () => {
        const pulls = Array.from({ length: 8 }, () => top('Mona', 80, 'lost'));
        const { traits } = model(pulls);

        expect(traits.cons.items[0].items.map((entry) => entry.pull.id)).toEqual(
            pulls.slice(0, 7).map((pull) => pull.id),
        );
    });

    it('counts copies from other banners for constellations', () => {
        const elsewhere = Array.from({ length: 6 }, () => ({
            ...top('Mona', 80, 'lost', 1, '2025-01-01 00:00:00'),
            bannerId: 'standard',
        }));
        const pulls = [top('Mona', 80, 'lost', 1, '2025-01-05 00:00:00')];

        expect(model(pulls, { allPulls: [...elsewhere, ...pulls] }).traits.cons.items[0].name).toBe('Mona');
    });

    it('skips constellations for weapons and for the 7th copy in another year', () => {
        const weapons = Array.from({ length: 7 }, () => ({ ...top('Sword', 80), itemType: 'Weapon' }));
        const old = Array.from({ length: 7 }, () => top('Mona', 80, 'lost', 0, '2024-12-01 00:00:00'));

        expect(model(weapons).traits.cons).toBeUndefined();
        expect(model([...old, top('Mona', 80)]).traits.cons).toBeUndefined();
    });

    it('marks 5★ at 91% of hard pity or later as comets', () => {
        expect(cometPity(RULE)).toBe(82);
        expect(cometPity({ hard: 80 })).toBe(73);

        const { traits } = model([top('A', 82), ...fill(20), top('B', 81)]);

        expect(traits.comet.items.map((entry) => entry.pull.name)).toEqual(['A']);
    });

    it('scores luck against the pity distribution', () => {
        const lucky = model([top('A', 20), ...fill(10), top('B', 25)]);
        const unlucky = model([top('A', 85, 'lost'), ...fill(10), top('B', 88, 'lost')]);

        expect(lucky.avg).toBe(22.5);
        expect(lucky.pct).toBeGreaterThan(0.9);
        expect(unlucky.pct).toBeLessThan(0.1);
        expect(model(fill(5)).pct).toBeNull();
    });

    it('counts lost 50:50s against luck like the luck line', () => {
        const won = model([top('A', 62, 'won'), ...fill(10), top('B', 62, 'won')]);
        const guaranteed = model([top('A', 62, 'guaranteed'), ...fill(10), top('B', 62, 'guaranteed')]);
        const lost = model([top('A', 62, 'lost'), ...fill(10), top('B', 62, 'lost')]);

        expect(won.pct).toBeGreaterThan(guaranteed.pct);
        expect(lost.pct).toBeLessThan(guaranteed.pct);
        expect(lost.pct).toBeLessThan(0.3);
    });

    it('uses each pull banner rule when banners are combined', () => {
        const pulls = [top('A', 75), ...fill(10), { ...top('Sword', 75), bannerId: 'weapon' }];
        const { traits } = model(pulls, { ruleOf: weaponOr });

        expect(traits.comet.items.map((entry) => entry.pull.name)).toEqual(['Sword']);
    });

    it('scores combined luck against each banner expected pity', () => {
        const pulls = [
            top('A', 60, 'guaranteed'),
            ...fill(10),
            { ...top('Sword', 53, 'guaranteed'), bannerId: 'weapon' },
        ];
        const combined = model(pulls, { ruleOf: weaponOr });

        expect(combined.pct).toBeGreaterThan(0.4);
        expect(combined.pct).toBeLessThan(0.7);
    });

    it('keeps the same random layout for the same year and seed', () => {
        const pulls = [...fill(2, 1), ...fill(2, 3)];
        const a = model(pulls, { seed: 'character' });
        const b = model(pulls, { seed: 'character' });

        expect(a.background).toEqual(b.background);
        expect(a.nebulae).toEqual(b.nebulae);
        expect(model(pulls, { seed: 'weapon' }).background).not.toEqual(a.background);
    });
});

describe('traitGuide', () => {
    const guide = (rules) => traitGuide({ top: '5★', periodKind: 'patch', copySymbol: 'C', rules });

    it('describes every trait in order', () => {
        const traits = guide([RULE]);

        expect(Object.keys(traits)).toEqual(GALAXY_TRAITS);
        expect(traits.nova).toMatchObject({ name: 'Supernova', how: 'A 5★ at pity 10 or lower' });
        expect(traits.cons.how).toBe('A 5★ character reached C6 this year');
        expect(traits.nebula.how).toBe('Skipped a patch on the selected banners, one nebula per patch');
    });

    it('names the comet pity only when every banner shares it', () => {
        expect(guide([RULE, RULE]).comet.how).toBe('A 5★ at pity 82 or later');
        expect(guide([RULE, WEAPON_RULE]).comet.how).toBe('A 5★ near hard pity');
        expect(guide([]).comet.how).toBe('A 5★ near hard pity');
    });
});

describe('luckRank', () => {
    it('ranks against the odds from either end', () => {
        expect(luckRank(0.9)).toBe('Top 10% by the odds');
        expect(luckRank(0.2)).toBe('Bottom 20% by the odds');
        expect(luckRank(0.999)).toBe('Top 1% by the odds');
        expect(luckRank(null)).toBeNull();
    });
});

describe('pitySpread', () => {
    it('gives the standard deviation of the pity curve', () => {
        expect(pitySpread(RULE)).toBeCloseTo(24.31, 2);
    });

    it('returns null without hard pity', () => {
        expect(pitySpread(null)).toBeNull();
    });
});

describe('seededRandom', () => {
    it('stays in [0, 1)', () => {
        const random = seededRandom(42);
        const values = Array.from({ length: 100 }, random);

        expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...values)).toBeLessThan(1);
    });
});

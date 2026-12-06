import { coinRecord, isTop, longestStreak, multiPulls, rulesOf, topsOf } from './insights.js';
import { pityAtOdds } from './odds.js';
import { countsCoinFlips, isLimited } from './banners.js';
import { PERIOD_PLURAL, capital, dateOf, formatMonth, utcDay } from './format.js';
import { DAY } from '../serverTime.js';

const best = (list, score) =>
    list.reduce((found, item) => (found === null || score(item) > score(found) ? item : found), null);

const maxCount = (keys) => {
    const counts = new Map();
    const lastSeen = new Map();

    keys.forEach((key, index) => {
        counts.set(key, (counts.get(key) ?? 0) + 1);
        lastSeen.set(key, index);
    });

    const top = best([...counts], ([key, count]) => count + lastSeen.get(key) / (keys.length + 1));

    return top ?? [null, 0];
};

const limitedOf = (banners) => banners.filter(isLimited);

const hasCoinFlips = (banners) => banners.some((banner) => countsCoinFlips(banner) && banner.rule.rateUp === '50:50');

const canLoseCharacters = (banners) =>
    banners.some((banner) => banner.group === 'character' && countsCoinFlips(banner));

const characterRuleOf = (banners) =>
    banners.find((banner) => banner.group === 'character' && banner.rule?.hard)?.rule ?? null;

const ROCK_BOTTOM_ODDS = [0.02, 0.01, 0.003];

const rockBottomPity = (rule, level) => pityAtOdds(rule, ROCK_BOTTOM_ODDS[level - 1]);

const rockBottomLevel = (rule, pity) =>
    ROCK_BOTTOM_ODDS.filter((_, index) => pity >= rockBottomPity(rule, index + 1)).length;

const GROUPS = [
    { id: 'featured', title: 'Featured characters' },
    { id: 'lost', title: 'Lost 50:50s' },
    { id: 'tops', title: ({ top }) => `Limited ${top}` },
    { id: 'pulls', title: 'Limited pulls' },
    { id: 'cosmetics', title: 'Cosmetics' },
];

function context({ pulls: allPulls, banners: allBanners, periods, now, cosmeticOf }) {
    const banners = limitedOf(allBanners);
    const limitedIds = new Set(banners.map((banner) => banner.id));
    const pulls = allPulls.filter((pull) => limitedIds.has(pull.bannerId));
    const rules = rulesOf(banners);
    const tops = topsOf(pulls);
    const characterIds = new Set(banners.filter((banner) => banner.group === 'character').map((banner) => banner.id));
    const characters = tops.filter((pull) => characterIds.has(pull.bannerId));
    const featured = characters.filter((pull) => pull.kind !== 'lost');

    return {
        pulls,
        banners,
        periods,
        now,
        rules,
        tops,
        characters,
        featured,
        ruled: featured.filter((pull) => rules.get(pull.bannerId)?.hard),
        characterRule: characterRuleOf(banners),
        flips: coinRecord(tops).flips,
        cosmetics: cosmeticOf ? allPulls.filter((pull) => cosmeticOf(pull)) : [],
    };
}

const BADGES = [
    {
        id: 'first-try',
        title: 'First try',
        group: 'featured',
        hint: ({ top }) => `${top} at pity`,
        label: (_, at) => String(4 - at),
        tiers: [
            { at: 1, title: 'Third try' },
            { at: 2, title: 'Second try' },
            { at: 3, title: 'First try' },
        ],
        measure: ({ featured }) => {
            const quick = featured.filter((pull) => pull.pity >= 1 && pull.pity <= 3);

            if (!quick.length) return null;

            const pity = Math.min(...quick.map((pull) => pull.pity));
            const latest = quick.filter((pull) => pull.pity === pity).at(-1);

            return { value: 4 - pity, detail: `${latest.name} at pity ${pity}`, pull: latest };
        },
    },
    {
        id: 'early-bird',
        title: 'Early bird',
        group: 'featured',
        hint: ({ top }) => `Total ${top} at pity 1-30`,
        tiers: [1, 5, 10],
        measure: ({ featured }, { top }) => {
            const early = featured.filter((pull) => pull.pity >= 1 && pull.pity <= 30);
            const latest = early.at(-1);

            return (
                latest && {
                    value: early.length,
                    detail: `${early.length}x ${top} at pity 1-30`,
                    pull: latest,
                }
            );
        },
    },
    {
        id: 'double-gold',
        title: 'Double gold',
        group: 'tops',
        hint: ({ top }) => `${top} in one ten-pull`,
        tiers: [2, 3],
        measure: ({ pulls }, { top }) => {
            const most = Math.max(0, ...multiPulls(pulls).map((group) => group.filter(isTop).length));

            return { value: most, detail: `${most}x ${top} in one ten-pull` };
        },
    },
    {
        id: 'gold-rush',
        title: 'Gold rush',
        group: 'tops',
        hint: ({ top, period }) => `${top} in one ${period}`,
        tiers: [3, 5, 7],
        measure: ({ tops, periods }, { top }) => {
            const [index, count] = maxCount(tops.map((pull) => pull.period));

            return { value: count, detail: `${count}x ${top} in ${periods.list[index]?.label}` };
        },
    },
    {
        id: 'lucky-coin',
        title: 'Lucky coin',
        group: 'tops',
        needs: hasCoinFlips,
        hint: () => '50:50s won in a row',
        tiers: [4, 6, 8],
        measure: ({ flips }) => {
            const streak = longestStreak(flips, true);

            return { value: streak, detail: `Won ${streak} 50:50s in a row` };
        },
    },
    {
        id: 'cursed-coin',
        title: 'Cursed coin',
        group: 'tops',
        needs: hasCoinFlips,
        hint: () => '50:50s lost in a row',
        tiers: [4, 5, 6],
        measure: ({ flips }) => {
            const streak = longestStreak(flips, false);

            return { value: streak, detail: `Lost ${streak} 50:50s in a row` };
        },
    },
    {
        id: 'rock-bottom',
        title: 'Rock bottom',
        group: 'featured',
        hint: ({ top, characterRule: rule }) => (rule ? `${top} at pity` : `${top} at hard pity`),
        label: ({ characterRule: rule }, at) => {
            if (!rule) return null;

            const pity = rockBottomPity(rule, at);

            return `${pity}${at === ROCK_BOTTOM_ODDS.length && pity < rule.hard ? '+' : ''}`;
        },
        tiers: [1, 2, 3],
        measure: ({ ruled, rules }) => {
            const levelOf = (pull) => rockBottomLevel(rules.get(pull.bannerId), pull.pity);
            const worst = best(ruled, levelOf);

            if (!worst) return null;

            const value = levelOf(worst);
            const latest = ruled.filter((pull) => levelOf(pull) === value).at(-1);

            return { value, detail: `${latest.name} at pity ${latest.pity}`, pull: latest };
        },
    },
    {
        id: 'big-day',
        title: 'Big day',
        group: 'pulls',
        hint: () => 'Limited pulls in one day',
        tiers: [100, 200, 300],
        measure: ({ pulls }) => {
            const [, count] = maxCount(pulls.map((pull) => dateOf(pull.time)));

            return { value: count, detail: `${count}x pulls in one day` };
        },
    },
    {
        id: 'saver',
        title: 'Saver',
        group: 'pulls',
        hint: ({ period }) => `${capital(PERIOD_PLURAL[period])} skipped in a row`,
        tiers: [2, 3, 4],
        measure: ({ pulls, periods }) => {
            const active = new Set(pulls.map((pull) => pull.period));
            const pulled = periods.list.map((_, index) => active.has(index));

            if (!pulled.at(-1)) pulled.pop();

            const longest = longestStreak(pulled, false);

            return {
                value: longest,
                detail: `Skipped ${longest} ${PERIOD_PLURAL[periods.kind]}`,
            };
        },
    },
    {
        id: 'deja-vu',
        title: 'Déjà vu',
        group: 'lost',
        needs: canLoseCharacters,
        hint: ({ top }) => `Lost to the same ${top}`,
        tiers: [3, 5, 7],
        measure: ({ characters }) => {
            const lost = characters.filter((pull) => pull.kind === 'lost');
            const [name, count] = maxCount(lost.map((pull) => pull.name));
            const pull = lost.findLast((item) => item.name === name) ?? null;

            return { value: count, detail: `${count}x ${name}`, pull };
        },
    },
    {
        id: 'collector',
        title: 'Collector',
        group: 'tops',
        hint: ({ top }) => `Different featured ${top}`,
        tiers: [10, 30, 50],
        measure: ({ tops }, { top }) => {
            const isFeatured = (pull) => pull.kind === 'won' || pull.kind === 'guaranteed' || pull.kind === 'featured';
            const count = new Set(tops.filter(isFeatured).map((pull) => pull.name)).size;

            return { value: count, detail: `${count}x ${top}` };
        },
    },
    {
        id: 'thousand-club',
        title: 'Thousand club',
        group: 'pulls',
        hint: () => 'Total limited pulls',
        label: (_, at) => at.toLocaleString('en'),
        tiers: [1000, 5000, 10000],
        measure: ({ pulls }) => ({
            value: pulls.length,
            detail: `${pulls.length.toLocaleString('en')}x pulls`,
        }),
    },
    {
        id: 'veteran',
        title: 'Veteran',
        group: 'pulls',
        hint: () => 'Years since your first limited pull',
        tiers: [2, 3, 5],
        measure: ({ pulls, now }) => {
            const first = pulls[0];

            if (!first) return null;

            const years = Math.floor((now - utcDay(dateOf(first.time))) / (365.25 * DAY));

            return { value: years, detail: `Pulling since ${formatMonth(first.time)}` };
        },
    },
    {
        id: 'glow-up',
        title: 'Glow-Up',
        group: 'cosmetics',
        needs: (_, { cosmeticOf }) => Boolean(cosmeticOf),
        hint: () => 'Cosmetics pulled',
        tiers: [10, 25, 50],
        measure: ({ cosmetics }) => ({
            value: cosmetics.length,
            detail: `${cosmetics.length}x cosmetics`,
        }),
    },
];

export const RARITIES = [3, 4, 5];

const labelOf = (_, at) => String(at);

const tiersOf = (badge) => badge.tiers.map((tier) => (typeof tier === 'number' ? { at: tier } : tier));

const badgesFor = (banners, cosmeticOf) =>
    BADGES.filter((badge) => !badge.needs || badge.needs(limitedOf(banners), { cosmeticOf }));

export function badgeGuide({ banners, periods, topLabel = '5★', cosmeticOf = null, titles = {} }) {
    const words = { top: topLabel, period: periods.kind, characterRule: characterRuleOf(limitedOf(banners)) };
    const shown = badgesFor(banners, cosmeticOf);

    return GROUPS.map((group) => ({
        id: group.id,
        title: typeof group.title === 'function' ? group.title(words) : group.title,
        badges: shown
            .filter((badge) => badge.group === group.id)
            .map((badge) => {
                const tiers = tiersOf(badge);

                return {
                    id: badge.id,
                    title: badge.title,
                    hint: badge.hint(words),
                    tiers: RARITIES.map((rarity) => {
                        const index = rarity - 6 + tiers.length;
                        const tier = tiers[index];

                        return tier
                            ? {
                                  rarity,
                                  label: (badge.label ?? labelOf)(words, tier.at) ?? '–',
                                  title: titles[badge.id]?.[index] ?? tier.title ?? null,
                              }
                            : null;
                    }),
                };
            }),
    })).filter((group) => group.badges.length > 0);
}

export function earnBadges({
    pulls,
    banners,
    periods,
    topLabel = '5★',
    now = Date.now(),
    cosmeticOf = null,
    titles = {},
}) {
    const ctx = context({ pulls, banners, periods, now, cosmeticOf });
    const words = { top: topLabel, period: periods.kind, characterRule: ctx.characterRule };

    return badgesFor(banners, cosmeticOf).map((badge) => {
        const tiers = tiersOf(badge);
        const measured = badge.measure(ctx, words) || null;
        const level = measured ? tiers.filter((tier) => measured.value >= tier.at).length : 0;
        const index = Math.max(0, level - 1);

        return {
            id: badge.id,
            title: titles[badge.id]?.[index] ?? tiers[index].title ?? badge.title,
            earned: level > 0,
            level,
            rarity: level > 0 ? 5 - tiers.length + level : 0,
            detail: level > 0 ? measured.detail : null,
            pull: level > 0 ? (measured.pull ?? null) : null,
        };
    });
}

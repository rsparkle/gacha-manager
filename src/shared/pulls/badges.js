import { PERIOD_PLURAL, coinRecord, dateOf, longestStreak, multiPulls } from './insights.js';

const DAY_MS = 24 * 3600 * 1000;

const WORDS = ['no', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

const word = (count) => WORDS[count] ?? String(count);

const Word = (count) => word(count).replace(/^./, (letter) => letter.toUpperCase());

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

const compact = (value) =>
    value >= 1000 ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1).replace(/\.0$/, '')}k` : String(value);

function context({ pulls, banners, periods, now }) {
    const rules = new Map(banners.map((banner) => [banner.id, banner.rule]));
    const tops = pulls.filter((pull) => pull.rank === 'top');
    const ruled = tops.filter((pull) => rules.get(pull.bannerId)?.hard);
    const used = new Set(pulls.map((pull) => pull.bannerId));
    const hardBanner =
        banners.find((banner) => banner.rule?.hard && used.has(banner.id)) ??
        banners.find((banner) => banner.rule?.hard);
    const characterIds = new Set(banners.filter((banner) => banner.characters).map((banner) => banner.id));
    const characterHard = banners.find((banner) => banner.characters && banner.rule?.hard)?.rule.hard ?? null;

    return {
        pulls,
        banners,
        periods,
        now,
        rules,
        tops,
        ruled,
        hard: hardBanner?.rule.hard ?? null,
        characterHard,
        featuredCharacters: ruled.filter((pull) => characterIds.has(pull.bannerId) && pull.kind !== 'lost'),
        flips: coinRecord(tops).flips,
    };
}

const BADGES = [
    {
        id: 'first-try',
        title: 'First try',
        tiers: [{ at: 1, title: 'Quick draw', goal: ({ top }) => `A ${top} at pity 5 or lower` }, { at: 2 }, { at: 6 }],
        goal: ({ top }, at) => `${Word(at - 1)} ${top} at pity 1`,
        measure: ({ tops }) => {
            const ones = tops.filter((pull) => pull.pity === 1);
            const latest = ones.at(-1);

            if (latest)
                return {
                    value: ones.length + 1,
                    token: ones.length > 1 ? `x${ones.length}` : '1',
                    detail: `${latest.name} at pity 1`,
                };

            const quick = tops.filter((pull) => pull.pity <= 5).at(-1);

            return quick && { value: 1, token: String(quick.pity), detail: `${quick.name} at pity ${quick.pity}` };
        },
        token: '5',
    },
    {
        id: 'early-bird',
        title: 'Early bird',
        tiers: [1, 5, 10],
        goal: ({ top }, at) => `${Word(at)} ${top} before pity 20`,
        measure: ({ tops }) => {
            const early = tops.filter((pull) => pull.pity < 20);
            const latest = early.filter((pull) => pull.bannerId !== 'standard').at(-1) ?? early.at(-1);

            return (
                latest && {
                    value: early.length,
                    token: String(early.length),
                    detail: `Pity ${latest.pity} for ${latest.name}`,
                }
            );
        },
        token: '1',
    },
    {
        id: 'double-gold',
        title: 'Double gold',
        tiers: [2, 3],
        goal: ({ top }, at) => `${Word(at)} ${top} in one ten-pull`,
        measure: ({ pulls }, { top }) => {
            const most = Math.max(0, ...multiPulls(pulls).map((group) => group.filter((p) => p.rank === 'top').length));

            return { value: most, token: String(most), detail: `${most} ${top} in one ten-pull` };
        },
        token: '2',
    },
    {
        id: 'gold-rush',
        title: 'Gold rush',
        tiers: [3, 5, 7],
        goal: ({ top, period }, at) => `${Word(at)} ${top} in one ${period}`,
        measure: ({ tops, periods }, { top }) => {
            const [index, count] = maxCount(tops.map((pull) => pull.period));

            return { value: count, token: String(count), detail: `${count} ${top} in ${periods.list[index]?.label}` };
        },
        token: '3',
    },
    {
        id: 'lucky-coin',
        title: 'Lucky coin',
        tiers: [4, 6, 8],
        goal: (_, at) => `Win ${word(at)} 50:50s in a row`,
        measure: ({ flips }) => {
            const streak = longestStreak(flips, true);

            return { value: streak, token: `x${streak}`, detail: `Won ${streak} 50:50s in a row` };
        },
        token: 'x4',
    },
    {
        id: 'cursed-coin',
        title: 'Cursed coin',
        tiers: [4, 5, 6],
        goal: (_, at) => `Lose ${word(at)} 50:50s in a row`,
        measure: ({ flips }) => {
            const streak = longestStreak(flips, false);

            return { value: streak, token: `x${streak}`, detail: `Lost ${streak} 50:50s in a row` };
        },
        token: 'x4',
    },
    {
        id: 'long-climb',
        title: 'The long climb',
        tiers: [1],
        goal: ({ characterHard: hard }) =>
            hard
                ? `A character banner pull at pity ${hard - 10}-${hard - 7}`
                : 'A character banner pull near hard pity',
        measure: ({ featuredCharacters, rules }) => {
            const climbs = featuredCharacters.filter((pull) => {
                const offset = pull.pity - rules.get(pull.bannerId).hard;

                return offset >= -10 && offset <= -7;
            });
            const latest = climbs.at(-1);

            return latest && { value: 1, token: String(latest.pity), detail: `Pity ${latest.pity} for ${latest.name}` };
        },
        token: ({ characterHard: hard }) => (hard ? String(hard - 10) : '-'),
    },
    {
        id: 'rock-bottom',
        title: 'Rock bottom',
        tiers: [-6, -5, -4],
        goal: ({ top, hard }, at) => (hard ? `A ${top} at pity ${hard + at}+` : `A ${top} near hard pity`),
        measure: ({ ruled, rules }) => {
            const offset = (pull) => pull.pity - rules.get(pull.bannerId).hard;
            const worst = best(ruled, offset);

            if (!worst) return null;

            const value = offset(worst);
            const latest = ruled.filter((pull) => offset(pull) >= Math.min(value, -4)).at(-1);

            return { value, token: String(latest.pity), detail: `${latest.name} at pity ${latest.pity}` };
        },
        token: ({ hard }) => (hard ? String(hard - 6) : '-'),
    },
    {
        id: 'big-day',
        title: 'Big day',
        tiers: [50, 100, 200],
        goal: (_, at) => `${at} pulls in one day`,
        measure: ({ pulls }) => {
            const [, count] = maxCount(pulls.map((pull) => dateOf(pull.time)));

            return { value: count, token: String(count), detail: `${count} pulls in one day` };
        },
        token: '50',
    },
    {
        id: 'saver',
        title: 'Saver',
        tiers: [2, 3, 4],
        goal: ({ period }, at) => `Skip ${word(at)} ${PERIOD_PLURAL[period]} in a row`,
        measure: ({ pulls, periods }) => {
            const active = new Set(pulls.map((pull) => pull.period));
            let run = 0;
            let longest = 0;

            for (let index = 0; index < periods.list.length; index++) {
                run = active.has(index) ? 0 : run + 1;
                longest = Math.max(longest, run);
            }

            return {
                value: longest,
                token: String(longest),
                detail: `Skipped ${longest} ${PERIOD_PLURAL[periods.kind]}`,
            };
        },
        token: '2',
    },
    {
        id: 'deja-vu',
        title: 'Déjà vu',
        tiers: [3, 5, 7],
        goal: ({ top }, at) => `The same ${top} ${word(at)} times`,
        measure: ({ tops }) => {
            const [name, count] = maxCount(
                tops.filter((pull) => pull.bannerId !== 'standard').map((pull) => pull.name),
            );

            return { value: count, token: `x${count}`, detail: `${name} x${count}` };
        },
        token: 'x3',
    },
    {
        id: 'collector',
        title: 'Collector',
        tiers: [10, 30, 50],
        goal: ({ top }, at) => `${Word(at)} different ${top}`,
        measure: ({ tops }, { top }) => {
            const count = new Set(tops.map((pull) => pull.name)).size;

            return { value: count, token: String(count), detail: `${count} different ${top}` };
        },
        token: '10',
    },
    {
        id: 'thousand',
        title: 'Thousand club',
        tiers: [1000, 5000, 10000],
        goal: (_, at) => `${at.toLocaleString('en')} pulls`,
        measure: ({ pulls }) => ({
            value: pulls.length,
            token: compact(pulls.length),
            detail: `${pulls.length.toLocaleString('en')} pulls`,
        }),
        token: '1k',
    },
    {
        id: 'veteran',
        title: 'Veteran',
        tiers: [2, 3, 5],
        goal: (_, at) => `${Word(at)} years of pulls`,
        measure: ({ pulls, now }) => {
            const first = pulls[0];

            if (!first) return null;

            const years = Math.floor((now - Date.parse(`${dateOf(first.time)}T00:00:00Z`)) / (365.25 * DAY_MS));
            const since = new Date(`${dateOf(first.time)}T00:00:00Z`).toLocaleDateString('en', {
                month: 'short',
                year: 'numeric',
                timeZone: 'UTC',
            });

            return { value: years, token: `${years}y`, detail: `Pulling since ${since}` };
        },
        token: '2y',
    },
];

export function earnBadges({ pulls, banners, periods, topLabel = '5★', now = Date.now() }) {
    const ctx = context({ pulls, banners, periods, now });
    const words = { top: topLabel, period: periods.kind, hard: ctx.hard, characterHard: ctx.characterHard };

    return BADGES.map((badge) => {
        const tiers = badge.tiers.map((tier) => (typeof tier === 'number' ? { at: tier } : tier));
        const goalOf = (tier) => (tier.goal ?? badge.goal)(words, tier.at);
        const measured = badge.measure(ctx, words) || null;
        const level = measured ? tiers.filter((tier) => measured.value >= tier.at).length : 0;
        const titleOf = (tier) => tier.title ?? badge.title;
        const current = tiers[Math.max(0, level - 1)];
        const next = tiers[level];

        return {
            id: badge.id,
            title: titleOf(current),
            earned: level > 0,
            level,
            rarity: level > 0 ? 5 - tiers.length + level : 0,
            tiers: tiers.length,
            token: level > 0 ? measured.token : typeof badge.token === 'function' ? badge.token(ctx) : badge.token,
            detail: level > 0 ? measured.detail : goalOf(tiers[0]),
            next: next ? goalOf(next) : null,
        };
    });
}

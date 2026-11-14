export const DEFAULT_BASE_RATE = 0.006;

export function rateAt(rule, pull) {
    const base = rule.base ?? DEFAULT_BASE_RATE;

    if (rule.hard && pull >= rule.hard) return 1;
    if (!rule.soft || !rule.hard || pull < rule.soft) return base;

    const step = (1 - base) / (rule.hard - rule.soft + 1);

    return Math.min(1, base + (pull - rule.soft + 1) * step);
}

export function chanceWithin(rule, current, count) {
    let miss = 1;

    for (let pull = 1; pull <= count; pull++) miss *= 1 - rateAt(rule, current + pull);

    return 1 - miss;
}

export function expectedPity(rule) {
    if (!rule?.hard) return null;

    let survive = 1;
    let expected = 0;

    for (let pull = 1; pull <= rule.hard; pull++) {
        const rate = rateAt(rule, pull);

        expected += pull * survive * rate;
        survive *= 1 - rate;
    }

    return expected;
}

export function bannerOdds(rule, current, perPull = null) {
    if (!rule?.hard) return null;

    const left = Math.max(rule.hard - current, 0);
    const softIn = rule.soft ? Math.max(rule.soft - current, 0) : null;

    return {
        nextTen: chanceWithin(rule, current, Math.min(10, left)),
        softIn,
        beforeSoft: softIn > 1 ? chanceWithin(rule, current, softIn - 1) : null,
        worstPulls: left,
        worstCost: perPull ? left * perPull : null,
    };
}

export function formatChance(value) {
    if (value === null || value === undefined) return '-';

    const percent = value * 100;

    if (percent >= 99.95) return '100%';

    return `${percent.toFixed(percent < 10 ? 1 : 0)}%`;
}

export function softPityText(odds) {
    if (odds.softIn === null) return '-';

    return odds.softIn <= 1 ? 'Active' : `${odds.softIn} pulls`;
}

export function worstCaseText(odds, currency = '') {
    if (odds.worstCost === null) return `${odds.worstPulls} pulls`;

    return [`${odds.worstPulls} pulls ·`, odds.worstCost.toLocaleString('en'), currency].filter(Boolean).join(' ');
}

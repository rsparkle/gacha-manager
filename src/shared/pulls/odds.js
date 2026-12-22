export const DEFAULT_BASE_RATE = 0.006;

export function rateAt(rule, pull) {
    const base = rule.base ?? DEFAULT_BASE_RATE;

    if (rule.hard && pull >= rule.hard) return 1;
    if (!rule.soft || !rule.hard || pull < rule.soft) return base;
    if (rule.plateau) return rule.plateau;

    const step = rule.step ?? (1 - base) / (rule.hard - rule.soft + 1);

    const late = rule.late ? Math.max(0, pull - rule.late.from + 1) : 0;

    return Math.min(1, base + (pull - rule.soft + 1 - late) * step + late * (rule.late?.step ?? 0));
}

const offRateAt = (rule, pull) => Math.min(rule.offRate, 1 - rateAt(rule, pull));

export function featuredChanceAt(rule, pull) {
    const rate = rateAt(rule, pull);

    return rate / (rate + offRateAt(rule, pull));
}

export const featuredChance = (rule) =>
    rule?.featuredRate ?? (rule?.rateUp ? Number(rule.rateUp.split(':')[0]) / 100 : 1);

function featuredCycle(rule) {
    const win = featuredChance(rule);
    let states = new Map([[0, 1]]);
    let length = 0;
    let tops = 0;

    for (let pull = 1; pull <= rule.featuredHard; pull++) {
        const next = new Map();
        const forced = pull >= rule.featuredHard;

        for (const [pity, mass] of states) {
            const hit = forced ? mass : mass * rateAt(rule, pity + 1);
            const featured = forced ? mass : hit * win;

            tops += hit;
            length += pull * featured;

            if (mass - hit) next.set(pity + 1, (next.get(pity + 1) ?? 0) + mass - hit);
            if (hit - featured) next.set(0, (next.get(0) ?? 0) + hit - featured);
        }

        states = next;
    }

    return { length, tops };
}

export function pityAtOdds(rule, chance) {
    let reach = 1;

    for (let pity = 1; pity < rule.hard; pity++) {
        if (reach <= chance) return pity;

        reach *= 1 - rateAt(rule, pity);
    }

    return rule.hard;
}

export function pityOdds(rule) {
    const odds = [];
    let survive = 1;

    for (let pull = 1; pull <= rule.hard; pull++) {
        const rate = rateAt(rule, pull);

        odds.push(survive * rate);
        survive *= 1 - rate;
    }

    return odds;
}

export const meanPity = (odds) => odds.reduce((sum, chance, i) => sum + (i + 1) * chance, 0);

export function expectedPity(rule) {
    if (!rule?.hard) return null;

    if (rule.featuredHard && !rule.offRate) {
        const cycle = featuredCycle(rule);

        return cycle.length / cycle.tops;
    }

    return meanPity(pityOdds(rule));
}

const lossCosts = new WeakMap();

function lossCostTable(rule) {
    const win = featuredChance(rule);
    const cost = Array.from({ length: rule.hard }, () => new Float64Array(rule.featuredHard));

    for (let f = rule.featuredHard - 1; f >= 0; f--) {
        for (let s = rule.hard - 1; s >= 0; s--) {
            if (f + 1 >= rule.featuredHard) {
                cost[s][f] = 1;
                continue;
            }

            const rate = rateAt(rule, s + 1);
            const miss = rate < 1 ? (1 - rate) * cost[s + 1][f + 1] : 0;

            cost[s][f] = 1 + miss + rate * (1 - win) * cost[0][f + 1];
        }
    }

    return cost[0];
}

export function lossCost(rule, featuredPity) {
    if (rule?.offRate) return 0;
    if (!rule?.featuredHard || rule.guarantee !== false) return null;
    if (!lossCosts.has(rule)) lossCosts.set(rule, lossCostTable(rule));

    const table = lossCosts.get(rule);

    return table[Math.min(Math.max(featuredPity ?? 0, 0), table.length - 1)];
}

export function radianceRate({ featured, afterWin }) {
    let share = featured.map((_, counter) => (counter === 0 ? 1 : 0));

    for (let i = 0; i < 500; i++) {
        const next = featured.map(() => 0);

        share.forEach((mass, counter) => {
            next[afterWin[counter]] += mass * featured[counter];
            next[Math.min(counter + 1, featured.length - 1)] += mass * (1 - featured[counter]);
        });

        share = next;
    }

    return share.reduce((sum, mass, counter) => sum + mass * featured[counter], 0);
}

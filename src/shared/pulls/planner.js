import { featuredChance, rateAt } from './odds.js';

const DONE = 0.9999;
const SETTLED = 1 - 1e-9;
const EMPTY = 1e-15;
const PULL_CAP = 3000;

const keepsGuarantee = (rule) => Boolean(rule?.rateUp) && rule.guarantee !== false;

function certainAt(rule) {
    for (let pull = 1; pull < rule.hard; pull++) if (rateAt(rule, pull) >= 1) return pull;

    return rule.hard;
}

function radianceWorst(rule, hard, copies, counter, guaranteed, firstCost) {
    const { featured, afterWin } = rule.radiance;
    const top = featured.length - 1;

    const walk = (left, c, g, cost) => {
        if (left === 0) return 0;
        if (g) return cost + walk(left - 1, c, false, hard);

        const options = [];

        if (featured[c] > 0) options.push(cost + walk(left - 1, afterWin[c], false, hard));
        if (featured[c] < 1) options.push(cost + walk(left, Math.min(c + 1, top), true, hard));

        return Math.max(...options);
    };

    return walk(copies, counter, guaranteed, firstCost);
}

export function worstCase(
    rule,
    { current = 0, guaranteed = false, copies = 1, featured = 0, radiance = null, special = false } = {},
) {
    if (!rule?.hard) return null;

    const hard = certainAt(rule);

    if (special && rule.periodGuarantee) {
        const rest = copies > 1 ? worstCase(rule, { guaranteed, copies: copies - 1 }) : 0;

        return rest === null ? null : Math.max(hard - current, 1) + rest;
    }

    if (rule.featuredHard) return Math.max(rule.featuredHard - featured, 1) + (copies - 1) * rule.featuredHard;
    if (rule.rateUp && !keepsGuarantee(rule)) return null;

    const firstCost = Math.max(hard - current, 1);

    if (rule.radiance) {
        return radianceWorst(rule, hard, copies, radiance ?? rule.radiance.start, guaranteed, firstCost);
    }

    const perCopy = rule.rateUp ? hard * 2 : hard;

    return firstCost + (rule.rateUp && !guaranteed ? hard : 0) + (copies - 1) * perCopy;
}

export function planCurve(
    rule,
    { current = 0, guaranteed = false, copies = 1, featured = 0, radiance = null, special = false } = {},
) {
    if (!rule?.hard || copies < 1) return [0];

    const hard = rule.offRate ? 1 : rule.hard;
    const win = rule.chosenRate ?? featuredChance(rule);
    const guards = keepsGuarantee(rule) ? 2 : 1;
    const lostGuarantee = guards - 1;
    const spans = rule.featuredHard ?? 1;
    const counters = rule.radiance?.featured.length ?? 1;
    const winAt = (c) => (rule.radiance ? rule.radiance.featured[c] : win);
    const afterWin = (c) => (rule.radiance ? rule.radiance.afterWin[c] : c);
    const afterLoss = (c) => Math.min(c + 1, counters - 1);
    const specials = rule.periodGuarantee ? 2 : 1;
    const worst = worstCase(rule, { current, guaranteed, copies, featured, radiance, special });
    const last = Math.min(worst ?? PULL_CAP, PULL_CAP);
    const at = (s, k, g, c, p, f) => ((((s * copies + k) * guards + g) * counters + c) * hard + p) * spans + f;

    const startFeatured = rule.featuredHard ? Math.min(Math.max(featured, 0), spans - 1) : 0;
    const startPity = Math.min(Math.max(current, 0), hard - 1, rule.featuredHard ? startFeatured : Infinity);
    const startCounter = rule.radiance ? Math.min(Math.max(radiance ?? rule.radiance.start, 0), counters - 1) : 0;

    const startSpecial = special && specials > 1 ? 1 : 0;
    const startGuard = guaranteed && lostGuarantee ? 1 : 0;

    const featuredHard = rule.featuredHard ?? 0;
    const rates = Array.from({ length: hard }, (_, pity) => rateAt(rule, pity + 1));
    const featuredRates = rule.offRate ? Array.from({ length: spans }, (_, f) => rateAt(rule, f + 1)) : null;
    let states = new Float64Array(specials * copies * guards * counters * hard * spans);
    let next = new Float64Array(states.length);
    let copyMass = new Float64Array(copies);
    let nextCopyMass = new Float64Array(copies);

    states[at(startSpecial, 0, startGuard, startCounter, startPity, startFeatured)] = 1;
    copyMass[0] = 1;

    const curve = [0];
    let done = 0;
    let lowest = 0;
    let highest = 0;

    for (let pull = 1; pull <= last; pull++) {
        next.fill(0);
        nextCopyMass.fill(0);

        for (let s = 0; s < specials; s++) {
            for (let k = lowest; k <= highest; k++) {
                if (!copyMass[k]) continue;

                const finishing = k + 1 === copies;

                for (let g = 0; g < guards; g++) {
                    for (let c = 0; c < counters; c++) {
                        const chance = g || s ? 1 : winAt(c);
                        const wonAt = finishing ? -1 : at(0, k + 1, s ? g : 0, g || s ? c : afterWin(c), 0, 0);
                        const lostAt = at(s, k, lostGuarantee, afterLoss(c), 0, 0);
                        const base = at(s, k, g, c, 0, 0);
                        let wonTotal = 0;
                        let kept = 0;

                        for (let p = 0; p < hard; p++) {
                            const row = base + p * spans;

                            for (let f = 0; f < spans; f++) {
                                const mass = states[row + f];

                                if (!mass) continue;

                                const forced = featuredHard && f + 1 >= featuredHard;
                                const hit = forced ? mass : mass * (featuredRates?.[f] ?? rates[p]);
                                const won = forced || featuredRates ? hit : hit * chance;
                                const step = featuredHard ? f + 1 : 0;

                                if (featuredRates && mass > hit) next[row + step] += mass - hit;
                                if (p + 1 < hard && mass > hit) next[row + spans + step] += mass - hit;
                                if (hit > won) next[lostAt + step] += hit - won;
                                wonTotal += won;
                                kept += mass - won;
                            }
                        }

                        if (finishing) done += wonTotal;
                        else {
                            next[wonAt] += wonTotal;
                            nextCopyMass[k + 1] += wonTotal;
                        }
                        nextCopyMass[k] += kept;
                    }
                }
            }
        }

        [states, next] = [next, states];
        [copyMass, nextCopyMass] = [nextCopyMass, copyMass];
        while (lowest < copies - 1 && copyMass[lowest] < EMPTY) lowest++;
        if (highest < copies - 1 && copyMass[highest + 1]) highest++;
        curve.push(Math.min(done, 1));

        if (worst === null && done >= DONE) break;
        if (worst !== null && done >= SETTLED) {
            while (curve.length <= last) curve.push(Math.min(done, 1));
            break;
        }
    }

    if (worst !== null) curve[curve.length - 1] = 1;

    return curve;
}

export function pullsFor(curve, chance) {
    const index = curve.findIndex((value) => value >= chance);

    return index === -1 ? null : index;
}

export function chanceWith(curve, pulls) {
    return curve[Math.min(Math.max(pulls, 0), curve.length - 1)];
}

function sharedCurve({ curve, free = 0, step = 1 }) {
    const end = curve.length - 1;
    const length = Math.max(Math.ceil(end / step) * step - free, 0) + 1;

    return Array.from({ length }, (_, n) => {
        const pulls = n + free;

        return chanceWith(curve, pulls - (pulls % step));
    });
}

function convolve(a, b) {
    const out = new Array(a.length + b.length - 1).fill(0);

    for (let i = 0; i < a.length; i++) {
        const mass = a[i] - (i ? a[i - 1] : 0);

        if (!mass) continue;

        for (let n = i; n < out.length; n++) out[n] += mass * b[Math.min(n - i, b.length - 1)];
    }

    return out.map((value) => Math.min(value, 1));
}

export function combinePlans(parts) {
    if (!parts.length) return [0];

    const combined = parts.map(sharedCurve).reduce(convolve);

    if (parts.every(({ curve }) => curve.at(-1) === 1)) combined[combined.length - 1] = 1;

    return combined;
}

export function averagePulls(curve) {
    return curve.reduce((sum, value) => sum + (1 - value), 0);
}

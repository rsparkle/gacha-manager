import { expectedPity, meanPity, pityOdds } from './odds.js';
import { averagePity } from './pity.js';
import { coinVariance, coinWeight, isFlip, isTop, longestRun, pullLuck } from './insights.js';
import { PERIOD_PLURAL, plural } from './format.js';

const BINARY_GAP = 20;
const NOVA_PITY = 10;
const COMET_SHARE = 0.91;
const STORM_RUN = 3;
const FULL_COPIES = 7;
const NEBULA_LIMIT = 6;
const BACKGROUND_LAYERS = [
    { count: 140, depths: [0.03, 0.11, 0.24], fade: null, size: 1, bright: 1 },
    { count: 110, depths: [0.34], fade: [1.4, 2.2], size: 0.85, bright: 0.9 },
    { count: 110, depths: [0.46], fade: [2.2, 3.4], size: 0.8, bright: 0.85 },
    { count: 110, depths: [0.6], fade: [3.4, 5], size: 0.75, bright: 0.8 },
];

export const GALAXY_TRAITS = ['binary', 'nova', 'core', 'nebula', 'storm', 'cons', 'aurora', 'comet'];

export const fullCopyLabel = (symbol) => `${symbol}${FULL_COPIES - 1}`;

export const yearOf = (time) => Number(String(time).slice(0, 4));

export const cometPity = (rule) => Math.round(rule.hard * COMET_SHARE);

const TRAIT_LOOKS = {
    binary: { name: 'Binary star', color: '#f2b53a' },
    nova: { name: 'Supernova', color: '#ffd27a' },
    core: { name: 'Golden core', color: '#f2b53a' },
    nebula: { name: 'Nebula', color: '#3fd6c6' },
    storm: { name: 'Dark storm', color: '#9a6bff' },
    cons: { name: 'Constellation', color: '#d6c2ff' },
    aurora: { name: 'Aurora', color: '#5be08a' },
    comet: { name: 'Comet', color: '#9cd2ff' },
};

export function traitGuide({ top, periodKind, copySymbol, rules = [] }) {
    const comets = [...new Set(rules.filter((rule) => rule?.hard).map(cometPity))];
    const how = {
        binary: `Two ${top} within ${BINARY_GAP} pulls of each other`,
        nova: `A ${top} at pity ${NOVA_PITY} or lower`,
        core: 'Luckier than average this year, by the odds',
        nebula: `Skipped a ${periodKind} on the selected banners, one nebula per ${periodKind}`,
        storm: `Lost ${STORM_RUN}+ rate-ups in a row`,
        cons: `A ${top} character reached ${fullCopyLabel(copySymbol)} this year`,
        aurora: `Pulled at least once in every ${periodKind} of the year`,
        comet: comets.length === 1 ? `A ${top} at pity ${comets[0]} or later` : `A ${top} near hard pity`,
    };

    return Object.fromEntries(GALAXY_TRAITS.map((key) => [key, { ...TRAIT_LOOKS[key], how: how[key] }]));
}

export function luckRank(pct) {
    if (pct === null || pct === undefined) return null;

    return pct >= 0.5
        ? `Top ${Math.max(1, Math.round((1 - pct) * 100))}% by the odds`
        : `Bottom ${Math.max(1, Math.round(pct * 100))}% by the odds`;
}

function normalCdf(z) {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const d = 0.3989423 * Math.exp((-z * z) / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));

    return z > 0 ? 1 - p : p;
}

export function pitySpread(rule) {
    if (!rule?.hard) return null;

    const odds = pityOdds(rule);
    const mu = meanPity(odds);
    const m2 = odds.reduce((sum, chance, i) => sum + (i + 1) ** 2 * chance, 0);

    return Math.sqrt(Math.max(0, m2 - mu * mu));
}

export const isNova = (model, pull) => Boolean(model?.traits.nova?.items.some((item) => item.pull.id === pull.id));

export function seededRandom(seed) {
    let state = seed >>> 0;

    return () => {
        state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9) >>> 0;

        return state / 4294967296;
    };
}

const hash = (text) => [...String(text)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

function armLayout(entries, random) {
    const count = Math.max(1, entries.length);

    return entries.map((entry, j) => {
        const t = (j + 0.5) / count;
        const arm = (entry.pull.period ?? 0) % 2;
        const r = Math.min(0.98, Math.max(0.08, 0.1 + 0.88 * Math.sqrt(t) + (random() - 0.5) * 0.06));
        const along = Math.pow(Math.max(0, (r - 0.06) / 0.94), 1 / 0.85);
        const theta = arm * Math.PI + along * 3.6 * Math.PI + (random() - 0.5) * 0.5 * (1 - r * 0.3);

        return { theta, r };
    });
}

function binaryPairs(tops) {
    const pairs = [];

    for (let i = 0; i < tops.length - 1; i++) {
        if (tops[i + 1].k - tops[i].k <= BINARY_GAP) {
            pairs.push([tops[i], tops[i + 1]]);
            i++;
        }
    }

    return pairs;
}

const longestLosses = (flips) => longestRun(flips, (entry) => entry.pull.kind === 'lost');

function fullCopyYears(allPulls, isCharacter, isStandard) {
    const copies = new Map();
    const reached = new Map();

    for (const pull of allPulls) {
        if (!isTop(pull) || !isCharacter(pull)) continue;

        const list = copies.get(pull.name) ?? [];

        if (list.length === FULL_COPIES) continue;

        list.push(pull.id);
        copies.set(pull.name, list);

        if (list.length === FULL_COPIES && !isStandard(pull))
            reached.set(pull.name, { year: yearOf(pull.time), ids: new Set(list) });
    }

    return reached;
}

function yearPeriods(year, periods, firstPeriod, used) {
    const last = periods.length - 1;

    return periods
        .map((period, index) => ({ label: period.label, start: period.start, index }))
        .filter(
            (period) =>
                period.index >= firstPeriod &&
                yearOf(period.start) === year &&
                (period.index < last || used.has(period.index)),
        );
}

function buildTraits(year, entries, context) {
    const { ruleOf, periods, periodKind, firstPeriod, used, reached, isCharacter, isStandard, copySymbol } = context;
    const tops = entries.filter((entry) => isTop(entry.pull));
    const flips = tops.filter((entry) => isFlip(entry.pull));
    const won = flips.filter((entry) => entry.pull.kind === 'won').length;
    const traits = {};

    const pairs = binaryPairs(tops);

    if (pairs.length) {
        traits.binary = {
            items: pairs,
            count: pairs.length,
            detail: pairs
                .map(([a, b]) => `${a.pull.name} & ${b.pull.name}, ${plural(b.k - a.k, 'pull')} apart`)
                .join(' · '),
        };
    }

    const novas = tops.filter((entry) => entry.pull.pity <= NOVA_PITY);

    if (novas.length) {
        traits.nova = {
            items: novas,
            count: novas.length,
            detail: novas.map((entry) => `${entry.pull.name} at pity ${entry.pull.pity}`).join(' · '),
        };
    }

    const candidates = yearPeriods(year, periods, firstPeriod, used);
    const skipped = candidates.filter((period) => !used.has(period.index));

    if (skipped.length) {
        traits.nebula = {
            items: skipped,
            count: skipped.length,
            detail: `Saved through ${skipped.map((period) => period.label).join(', ')}`,
        };
    } else if (candidates.length) {
        traits.aurora = { detail: `Pulled in all ${plural(candidates.length, periodKind, PERIOD_PLURAL[periodKind])}` };
    }

    const storm = longestLosses(flips);

    if (storm.length >= STORM_RUN) {
        traits.storm = {
            items: storm,
            detail: `${storm.length} losses in a row: ${storm.map((entry) => entry.pull.name).join(', ')}`,
        };
    }

    const constellations = [...new Set(tops.filter((entry) => isCharacter(entry.pull)).map((entry) => entry.pull.name))]
        .filter((name) => reached.get(name)?.year === year)
        .map((name) => ({ name, items: tops.filter((entry) => reached.get(name).ids.has(entry.pull.id)) }));

    if (constellations.length) {
        traits.cons = {
            items: constellations,
            detail: `${constellations.map((item) => item.name).join(', ')} reached ${fullCopyLabel(copySymbol)}`,
        };
    }

    const lined = new Set(constellations.map((item) => item.name));
    const copies = new Map();

    for (const entry of tops) {
        if (!isCharacter(entry.pull) || isStandard(entry.pull) || lined.has(entry.pull.name)) continue;
        if (!copies.has(entry.pull.name)) copies.set(entry.pull.name, []);
        copies.get(entry.pull.name).push(entry);
    }

    const links = [...copies.values()].filter((items) => items.length > 1);

    const comets = tops.filter((entry) => {
        const rule = ruleOf(entry.pull);

        return rule?.hard && entry.pull.pity >= cometPity(rule);
    });

    if (comets.length) {
        traits.comet = {
            items: comets,
            count: comets.length,
            detail: comets.map((entry) => `${entry.pull.name} at pity ${entry.pull.pity}`).join(' · '),
        };
    }

    return { traits, links, tops, flips, won };
}

function yearModel(year, entries, context) {
    const random = seededRandom(hash(`${context.seed}-${year}`));
    const local = entries.map((entry, j) => ({ ...entry, j }));
    const { traits, links, tops, flips, won } = buildTraits(year, local, context);
    const pitied = tops.map((entry) => entry.pull).filter((pull) => pull.pity);
    const avg = averagePity(pitied);
    const scored = pitied
        .filter((pull) => !pull.keepsPity)
        .map((pull) => {
            const rule = context.ruleOf(pull);

            return { pull, rule, stats: context.statsOf(rule) };
        })
        .filter(({ stats }) => stats?.sd);
    const variance = scored.reduce(
        (sum, { pull, rule, stats }) =>
            sum + stats.sd ** 2 + coinWeight(pull, rule, stats.average) ** 2 * coinVariance(pull, rule),
        0,
    );
    const luck = scored.reduce((sum, { pull, rule, stats }) => sum + pullLuck(pull, rule, stats.average), 0);
    const pct = variance ? normalCdf(luck / Math.sqrt(variance)) : null;

    if (pct !== null && pct >= 0.5) traits.core = { detail: luckRank(pct) };

    const nebulae = (traits.nebula?.items ?? []).slice(0, NEBULA_LIMIT).map((period, i) => ({
        period,
        angle: random() * Math.PI * 2,
        radius: 0.55 + random() * 0.4,
        color: period.index + i,
        blobs: Array.from({ length: 7 }, () => ({
            dx: (random() - 0.5) * 0.32,
            dy: (random() - 0.5) * 0.2,
            r: 0.08 + random() * 0.12,
            phase: random() * 6,
        })),
    }));

    const background = BACKGROUND_LAYERS.flatMap(({ count, depths, fade, size, bright }) =>
        Array.from({ length: count }, (_, i) => ({
            x: random(),
            y: random(),
            r: (random() * 1.2 + 0.2) * size,
            phase: random() * 6,
            depth: depths[i % depths.length],
            fade,
            bright,
        })),
    );

    return {
        year,
        entries: local,
        count: local.length,
        geometry: armLayout(local, seededRandom(hash(`${context.seed}-${year}-arms`))),
        tops,
        flips: flips.length,
        won,
        traits,
        links,
        avg,
        pct,
        nebulae,
        background,
    };
}

export function galaxyYears(
    pulls,
    {
        ruleOf = () => null,
        periods = [],
        periodKind = 'patch',
        allPulls = pulls,
        isCharacter = () => false,
        isStandard = () => false,
        copySymbol = 'C',
        seed = '',
    } = {},
) {
    if (!pulls.length) return [];

    const entries = pulls.map((pull, k) => ({ pull, k }));
    const statsByRule = new Map();
    const statsOf = (pullRule) => {
        if (!statsByRule.has(pullRule)) {
            const sd = pitySpread(pullRule);

            statsByRule.set(pullRule, sd === null ? null : { sd, average: expectedPity(pullRule) });
        }

        return statsByRule.get(pullRule);
    };
    const context = {
        ruleOf,
        statsOf,
        periods,
        periodKind,
        firstPeriod: pulls[0].period,
        used: new Set(pulls.map((pull) => pull.period)),
        reached: fullCopyYears(allPulls, isCharacter, isStandard),
        isCharacter,
        isStandard,
        copySymbol,
        seed,
    };
    const byYear = new Map();

    for (const entry of entries) {
        const year = yearOf(entry.pull.time);

        if (!byYear.has(year)) byYear.set(year, []);
        byYear.get(year).push(entry);
    }

    return [...byYear].sort(([a], [b]) => a - b).map(([year, list]) => yearModel(year, list, context));
}

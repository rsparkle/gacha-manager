import { bannerStats } from './pity.js';
import { defaultPoolOf } from './pullProcessor.js';
import { expectedPity } from './odds.js';
import { patchStartDate } from '../patches.js';

export const dateOf = (time) => time.slice(0, 10);

export const PERIOD_PLURAL = { patch: 'patches', month: 'months' };

export function rankName(rank) {
    const label = rank?.label ?? '5★';

    return label.includes('★') ? label : `${label}-rank`;
}

export function rankPlural(rank) {
    return rank?.plural ?? `${rankName(rank)}s`;
}

export function patchStarts(adapter, configPatches = []) {
    const starts = new Map(
        Object.entries(adapter?.patches ?? {}).map(([version, start]) => [version, start.slice(0, 10)]),
    );

    for (const patch of configPatches ?? []) {
        if (patch?.version_start) starts.set(patch.version, patchStartDate(patch));
    }

    return [...starts].map(([label, start]) => ({ label, start })).sort((a, b) => a.start.localeCompare(b.start));
}

function monthPeriods(from, to) {
    const periods = [];
    let [year, month] = from.split('-').map(Number);
    const [endYear, endMonth] = to.split('-').map(Number);

    while (year < endYear || (year === endYear && month <= endMonth)) {
        periods.push({
            label: new Date(Date.UTC(year, month - 1)).toLocaleDateString('en', {
                month: 'short',
                year: '2-digit',
                timeZone: 'UTC',
            }),
            start: `${year}-${String(month).padStart(2, '0')}-01`,
        });

        month++;

        if (month > 12) {
            month = 1;
            year++;
        }
    }

    return periods;
}

export function buildPeriods(starts, records, today) {
    if (!records.length) return { kind: 'patch', list: [] };

    const first = dateOf(records[0].time);
    const last = [dateOf(records.at(-1).time), today].sort().at(-1);
    const begun = starts.filter((period) => period.start <= last);

    if (begun.length === 0) return { kind: 'month', list: monthPeriods(first, last) };

    const firstIndex = Math.max(
        0,
        begun.findLastIndex((period) => period.start <= first),
    );

    return { kind: 'patch', list: begun.slice(firstIndex) };
}

function kindOf(outcome, rule) {
    return rule?.rateUp && outcome ? outcome : 'other';
}

const summary = (rank) => ({ count: rank?.count ?? 0, pityAvg: rank?.pityAvg ?? null });

export function analyzePulls(adapter, records, { periods = [], isStandard } = {}) {
    const poolOf = adapter.poolOf ?? defaultPoolOf;
    const bannerByPool = new Map();
    const ranked = new Map();
    const banners = [];

    for (const banner of adapter.banners ?? []) {
        const stats = bannerStats(adapter, banner, records, isStandard);
        const top = stats.ranks.find((rank) => rank.id === 'top');
        const mid = stats.ranks.find((rank) => rank.id === 'mid');
        const rule = banner.pity?.top ?? null;

        bannerByPool.set(banner.gachaType, banner);

        for (const pull of top?.history ?? []) {
            ranked.set(pull.id, {
                rank: 'top',
                pity: pull.pity,
                outcome: pull.outcome,
                kind: kindOf(pull.outcome, rule),
                rateUp: rule?.rateUp ?? null,
            });
        }

        for (const pull of mid?.history ?? []) ranked.set(pull.id, { rank: 'mid', pity: pull.pity });

        banners.push({
            id: banner.id,
            label: banner.label,
            oneTime: Boolean(banner.oneTime),
            characters: Boolean(banner.characters),
            rule,
            total: stats.total,
            current: top?.current ?? 0,
            guaranteed: top?.guaranteed ?? false,
            top: { ...summary(top), won: top?.won ?? 0, lost: top?.lost ?? 0 },
            mid: summary(mid),
        });
    }

    const pulls = [];
    let period = 0;

    for (const record of records) {
        const banner = bannerByPool.get(poolOf(record));

        if (!banner) continue;

        while (period + 1 < periods.length && periods[period + 1].start <= dateOf(record.time)) period++;

        const info = ranked.get(record.id);

        pulls.push({
            id: record.id,
            name: record.name,
            itemId: record.item_id,
            itemType: record.item_type,
            time: record.time,
            bannerId: banner.id,
            period,
            rank: info?.rank ?? null,
            pity: info?.pity ?? null,
            outcome: info?.outcome ?? null,
            kind: info?.kind ?? null,
            rateUp: info?.rateUp ?? null,
        });
    }

    return { pulls, banners };
}

export function periodSeries(pulls, periods, from = 0) {
    const series = periods.slice(from).map((period, offset) => ({
        index: from + offset,
        label: period.label,
        count: 0,
        tops: [],
    }));

    for (const pull of pulls) {
        const entry = series[pull.period - from];

        if (!entry) continue;

        entry.count++;

        if (pull.rank === 'top') entry.tops.push(pull);
    }

    return series;
}

const winChance = (rateUp) => Number(rateUp?.split(':')[0]) / 100 || 0.5;

const coinSwing = (pull, rule) => {
    if (!rule.rateUp) return 0;
    if (pull.kind === 'won') return 1 - winChance(rule.rateUp);
    if (pull.kind === 'lost') return -winChance(rule.rateUp);

    return 0;
};

export function luckSeries(tops, rules) {
    const expected = new Map();
    const points = [];
    let value = 0;

    for (const pull of tops) {
        const rule = rules.get(pull.bannerId);

        if (!rule?.hard) continue;
        if (!expected.has(pull.bannerId)) expected.set(pull.bannerId, expectedPity(rule));

        const average = expected.get(pull.bannerId);

        value += average - pull.pity + average * coinSwing(pull, rule);
        points.push({ pull, value });
    }

    return points;
}

export function coinRecord(tops) {
    const coins = tops.filter((pull) => (pull.rateUp ?? '50:50') === '50:50');
    const flips = coins
        .filter((pull) => pull.kind === 'won' || pull.kind === 'lost')
        .map((pull) => pull.kind === 'won');
    const won = flips.filter(Boolean).length;

    return {
        flips,
        won,
        lost: flips.length - won,
        guaranteed: coins.filter((pull) => pull.kind === 'guaranteed').length,
        rate: flips.length ? won / flips.length : null,
    };
}

export function longestStreak(flips, value) {
    let best = 0;
    let run = 0;

    for (const flip of flips) {
        run = flip === value ? run + 1 : 0;
        best = Math.max(best, run);
    }

    return best;
}

export function mostPulled(pulls, rank = 'mid', limit = 6) {
    const counts = new Map();

    for (const pull of pulls) {
        if (pull.rank === rank) counts.set(pull.name, (counts.get(pull.name) ?? 0) + 1);
    }

    return [...counts]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
        .slice(0, limit);
}

export function pityTrail(pulls) {
    let counter = 0;

    const points = pulls.map((pull) => {
        counter++;

        const point = { pity: counter, top: pull.rank === 'top' ? pull : null };

        if (point.top) counter = 0;

        return point;
    });

    return { points, current: counter };
}

export function multiPulls(pulls) {
    const groups = [];

    for (const pull of pulls) {
        const last = groups.at(-1);

        if (last && last[0].bannerId === pull.bannerId && last[0].time === pull.time) last.push(pull);
        else groups.push([pull]);
    }

    return groups;
}

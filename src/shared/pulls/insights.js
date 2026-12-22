import { averagePity, bannerStats, standardMatcher } from './pity.js';
import { countsCoinFlips, isCharacterType, isLimited } from './banners.js';
import { DEFAULT_TIMEZONE, countsAsPull, defaultPoolOf, timeFromUnix, unixFromTime } from './pullProcessor.js';
import { expectedPity, featuredChance, lossCost, pityAtOdds, pityOdds } from './odds.js';
import { dateOf, utcDay } from './format.js';
import { maintenanceMinutes, patchSettings, patchStartDate } from '../patches.js';
import { DAY, zonedInstant } from '../serverTime.js';

export const isTop = (pull) => pull.rank === 'top';

export const isFlip = (pull) => pull.kind === 'won' || pull.kind === 'lost';

export const topsOf = (pulls) => pulls.filter(isTop);

export const rulesOf = (banners) => new Map(banners.map((banner) => [banner.id, banner.rule]));

export function patchStarts(adapter, game = {}) {
    const starts = new Map(
        Object.entries(adapter?.patches ?? {}).map(([version, start]) => [
            version,
            { start: start.slice(0, 10), at: Date.parse(start) / 1000 },
        ]),
    );
    const zone = game?.global_utc_offset ?? DEFAULT_TIMEZONE;

    for (const patch of game?.patches ?? []) {
        if (!patch?.version_start) continue;

        const start = patchStartDate(patch);
        const minutes = maintenanceMinutes(patchSettings(game, patch))?.start ?? 0;

        starts.set(patch.version, { start, at: zonedInstant(start, minutes, zone).getTime() / 1000 });
    }

    return [...starts].map(([label, period]) => ({ label, ...period })).sort((a, b) => a.at - b.at);
}

const startOf = (period, timezone) => period.at ?? unixFromTime(`${period.start} 00:00:00`, timezone);

export function monthPeriods(from, to) {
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

export function buildPeriods(starts, records, { timezone = DEFAULT_TIMEZONE, now = Date.now() } = {}) {
    if (!records.length) return { kind: 'patch', list: [] };

    const first = unixFromTime(records[0].time, timezone);
    const last = Math.max(unixFromTime(records.at(-1).time, timezone), Math.floor(now / 1000));
    const begun = starts.filter((period) => startOf(period, timezone) <= last);

    if (begun.length === 0) {
        return {
            kind: 'month',
            list: monthPeriods(dateOf(records[0].time), dateOf(timeFromUnix(last * 1000, timezone))),
        };
    }

    const firstIndex = Math.max(
        0,
        begun.findLastIndex((period) => startOf(period, timezone) <= first),
    );

    return { kind: 'patch', list: begun.slice(firstIndex) };
}

function kindOf(outcome, banner) {
    const rule = banner.pity?.top ?? null;

    if (isLimited(banner) && rule && !rule.rateUp) return 'featured';
    if (!rule?.rateUp || !outcome) return 'other';
    if (!countsCoinFlips(banner) && outcome !== 'guaranteed') return 'other';

    return outcome;
}

const copiesOf = (adapter, banner, characters) => ({
    characters,
    copySymbol: adapter.copySymbols?.[characters ? 'character' : 'weapon'] ?? null,
    maxCopies: banner.maxCopies ?? (characters ? 7 : 5),
});

export function analyzePulls(adapter, records, { periods = [], isStandard, timezone } = {}) {
    const poolOf = adapter.poolOf ?? defaultPoolOf;
    const bannerByPool = new Map();
    const ranked = new Map();
    const banners = [];

    for (const banner of adapter.banners ?? []) {
        const stats = bannerStats(adapter, banner, records, isStandard, timezone);
        const top = stats.ranks.find((rank) => rank.id === 'top');
        const mid = stats.ranks.find((rank) => rank.id === 'mid');
        const rule = banner.pity?.top ?? null;

        bannerByPool.set(banner.gachaType, banner);

        for (const pull of top?.history ?? []) {
            ranked.set(pull.id, {
                rank: 'top',
                pity: pull.pity,
                kind: kindOf(pull.outcome, banner),
                rateUp: rule?.rateUp ?? null,
                winChance: pull.winChance,
                featuredPity: pull.featuredPity,
                keepsPity: pull.keepsPity,
            });
        }

        for (const pull of mid?.history ?? []) ranked.set(pull.id, { rank: 'mid', pity: pull.pity });

        banners.push({
            id: banner.id,
            label: banner.label,
            group: banner.group ?? null,
            main: Boolean(banner.main),
            coinFlips: banner.coinFlips !== false,
            oneTime: Boolean(banner.oneTime),
            limited: Boolean(banner.limited),
            ticket: banner.ticket ?? adapter.currency?.ticket ?? null,
            ...copiesOf(adapter, banner, banner.group === 'character'),
            mixed:
                banner.group === 'both'
                    ? { character: copiesOf(adapter, banner, true), weapon: copiesOf(adapter, banner, false) }
                    : null,
            rule,
            total: stats.total,
            current: top?.current ?? 0,
            featuredCurrent: top?.featuredCurrent ?? null,
            radiance: top?.radiance ?? null,
            multiOnly: Boolean(banner.multiOnly),
            guaranteed: top?.guaranteed ?? false,
        });
    }

    const pulls = [];
    const zone = timezone ?? DEFAULT_TIMEZONE;
    let period = 0;

    for (const record of records) {
        const banner = bannerByPool.get(poolOf(record));

        if (!banner || !countsAsPull(adapter, record)) continue;

        const at = unixFromTime(record.time, zone);

        while (period + 1 < periods.length && startOf(periods[period + 1], zone) <= at) period++;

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
            kind: info?.kind ?? null,
            rateUp: info?.rateUp ?? null,
            winChance: info?.winChance ?? null,
            featuredPity: info?.featuredPity ?? null,
            keepsPity: info?.keepsPity ?? false,
        });
    }

    return { pulls, banners };
}

const entryPeriods = (adapter, entry, game) =>
    buildPeriods(patchStarts(adapter, game), entry?.list ?? [], { timezone: entry?.timezone });

export const analyzeEntry = (adapter, entry, periods) =>
    analyzePulls(adapter, entry?.list ?? [], {
        periods: periods.list,
        isStandard: standardMatcher(adapter.standardPool, entry?.timezone),
        timezone: entry?.timezone,
    });

const analyzed = new WeakMap();

export function analyzeFor(adapter, entry, game) {
    const cached = entry && analyzed.get(entry);

    if (cached?.adapter === adapter && cached.game === game) return cached.result;

    const periods = entryPeriods(adapter, entry, game);
    const result = { periods, analysis: analyzeEntry(adapter, entry, periods) };

    if (entry) analyzed.set(entry, { adapter, game, result });

    return result;
}

export const countPulls = (adapter, records = []) => records.filter((record) => countsAsPull(adapter, record)).length;

const dayBefore = (date) => new Date(utcDay(date) - DAY).toISOString().slice(0, 10);

export function periodSeries(pulls, { kind, list }, from = 0) {
    const dated = kind === 'patch';
    const series = list.slice(from).map((period, offset) => {
        const next = list[from + offset + 1]?.start;

        return {
            index: from + offset,
            label: period.label,
            start: dated ? period.start : null,
            end: dated && next ? dayBefore(next) : null,
            count: 0,
        };
    });

    for (const pull of pulls) {
        const entry = series[pull.period - from];

        if (entry) entry.count++;
    }

    return series;
}

const coinSwing = (pull, rule) => {
    if (!rule.rateUp) return 0;

    const chance = pull.winChance ?? featuredChance(rule);

    if (pull.kind === 'won') return 1 - chance;
    if (pull.kind === 'lost') return -chance;

    return 0;
};

export const coinWeight = (pull, rule, average) => lossCost(rule, pull.featuredPity) ?? average;

export const pullLuck = (pull, rule, average) =>
    average - pull.pity + coinWeight(pull, rule, average) * coinSwing(pull, rule);

export const coinVariance = (pull, rule) => {
    if (!rule.rateUp || !isFlip(pull)) return 0;

    const chance = pull.winChance ?? featuredChance(rule);

    return chance * (1 - chance);
};

export function luckSeries(tops, rules) {
    const expected = new Map();
    const points = [];
    let value = 0;

    for (const pull of tops) {
        const rule = rules.get(pull.bannerId);

        if (!rule?.hard || pull.keepsPity) continue;
        if (!expected.has(pull.bannerId)) expected.set(pull.bannerId, expectedPity(rule));

        value += pullLuck(pull, rule, expected.get(pull.bannerId));
        points.push({ pull, value });
    }

    return points;
}

export function mergeLuck(lines) {
    const steps = lines
        .flatMap((line) =>
            line.points.map((point, i) => ({
                time: point.time,
                change: point.value - (line.points[i - 1]?.value ?? 0),
            })),
        )
        .sort((a, b) => a.time - b.time);
    let value = 0;

    return {
        start: Math.min(...lines.map((line) => line.start)),
        points: steps.map((step) => ({ time: step.time, value: (value += step.change) })),
    };
}

export function pullSummary(pulls) {
    const tops = topsOf(pulls);

    return { pulls: pulls.length, tops: tops.length, avgPity: averagePity(tops), winRate: coinRecord(tops).rate };
}

export function coinRecord(tops) {
    const coins = tops.filter((pull) => (pull.rateUp ?? '50:50') === '50:50');
    const flips = coins.filter(isFlip).map((pull) => pull.kind === 'won');
    const won = flips.filter(Boolean).length;

    return {
        flips,
        won,
        lost: flips.length - won,
        rate: flips.length ? won / flips.length : null,
    };
}

export function mergeLosses(tops) {
    const pending = new Map();
    const items = [];

    tops.forEach((pull, order) => {
        const losses = pending.get(pull.bannerId) ?? [];

        if (pull.kind === 'lost') {
            pending.set(pull.bannerId, [...losses, { pull, order }]);
            return;
        }

        const merged = pull.kind === 'won' || pull.kind === 'guaranteed' ? losses : [];

        if (merged.length) pending.delete(pull.bannerId);

        items.push({
            pull,
            losses: merged.map((loss) => loss.pull),
            pity: merged.reduce((sum, loss) => sum + (loss.pull.keepsPity ? 0 : loss.pull.pity), pull.pity),
            order,
        });
    });

    for (const losses of pending.values()) {
        for (const { pull, order } of losses) items.push({ pull, losses: [], pity: pull.pity, order });
    }

    return items.sort((a, b) => a.order - b.order);
}

export function longestRun(items, matches) {
    let best = [];
    let run = [];

    for (const item of items) {
        if (!matches(item)) {
            run = [];
            continue;
        }

        run.push(item);
        if (run.length > best.length) best = [...run];
    }

    return best;
}

export const longestStreak = (flips, value) => longestRun(flips, (flip) => flip === value).length;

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

export function cosmeticCollection(adapter, pulls, namePool = pulls) {
    if (!adapter?.cosmeticOf) return [];

    const names = new Map(
        namePool.filter((pull) => isCharacterType(adapter, pull.itemType)).map((pull) => [pull.itemId, pull.name]),
    );
    const owners = new Map();

    for (const pull of pulls) {
        const cosmetic = adapter.cosmeticOf(pull);

        if (!cosmetic) continue;

        const slots = owners.get(cosmetic.owner) ?? new Map();
        const slot = slots.get(cosmetic.slot) ?? { names: [], count: 0 };

        slot.count++;
        if (!slot.names.includes(pull.name)) slot.names.push(pull.name);
        slots.set(cosmetic.slot, slot);
        owners.delete(cosmetic.owner);
        owners.set(cosmetic.owner, slots);
    }

    return [...owners].reverse().map(([owner, slots]) => ({
        id: owner,
        name: names.get(owner) ?? `#${owner}`,
        slots: adapter.cosmeticSlots.map((slot) => ({ ...slot, ...(slots.get(slot.id) ?? { names: [], count: 0 }) })),
    }));
}

export function pityTrail(pulls) {
    let counter = 0;

    const points = pulls.map((pull) => {
        counter++;

        const point = { pity: counter, top: isTop(pull) ? pull : null };

        if (point.top && !pull.keepsPity) counter = 0;

        return point;
    });

    return { points, current: counter };
}

const HISTOGRAM_BUCKETS = 18;
const HISTOGRAM_TAIL_ODDS = 0.15;

function evenRanges(from, to, size) {
    const ranges = [];

    for (let start = from; start <= to; start += size) ranges.push([start, Math.min(to, start + size - 1)]);

    return ranges;
}

function splitRanges(from, to, count) {
    const length = to - from + 1;

    return Array.from({ length: count }, (_, i) => [
        from + Math.round((i * length) / count),
        from + Math.round(((i + 1) * length) / count) - 1,
    ]);
}

function histogramRanges(rule, size) {
    if (!rule.soft || rule.soft > rule.hard) return evenRanges(1, rule.hard, size);

    const before = evenRanges(1, rule.soft - 1, size);

    if (rule.plateau) return [...before, ...evenRanges(rule.soft, rule.hard, size)];

    const tail = Math.max(rule.soft + 1, pityAtOdds(rule, HISTOGRAM_TAIL_ODDS));
    const ramp = splitRanges(rule.soft, tail - 1, Math.max(1, Math.round((tail - rule.soft) / size)));

    return [...before, ...ramp, [tail, rule.hard]];
}

export function pityHistogram(tops, rule) {
    const size = Math.ceil(rule.hard / HISTOGRAM_BUCKETS);
    const pulls = tops.filter((pull) => pull.pity);
    const buckets = histogramRanges(rule, size).map(([from, to]) => ({ from, to, pulls: [] }));

    for (const pull of pulls) {
        (buckets.find((bucket) => pull.pity <= bucket.to) ?? buckets.at(-1)).pulls.push(pull);
    }

    const ramped = pulls.filter((pull) => !pull.keepsPity);
    const soft =
        rule.soft && ramped.length
            ? {
                  pity: rule.soft,
                  share: ramped.filter((pull) => pull.pity >= rule.soft).length / ramped.length,
                  expected: pityOdds(rule)
                      .slice(rule.soft - 1)
                      .reduce((sum, chance) => sum + chance, 0),
              }
            : null;

    return { total: pulls.length, buckets, soft };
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

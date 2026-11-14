import { DEFAULT_TIMEZONE, defaultPoolOf, nameKey, unixFromTime } from './pullProcessor.js';

export const averagePity = (pulls) =>
    pulls.length ? pulls.reduce((sum, pull) => sum + pull.pity, 0) / pulls.length : null;

export function standardMatcher(standardPool = [], timezone = DEFAULT_TIMEZONE) {
    const since = new Map(
        standardPool.map((item) =>
            typeof item === 'string' ? [nameKey(item), -Infinity] : [nameKey(item.name), Date.parse(item.since) / 1000],
        ),
    );

    return (record) => {
        const from = since.get(nameKey(record.name));

        return from !== undefined && unixFromTime(record.time, timezone) >= from;
    };
}

function outcomeOf(record, rule, guaranteed, isStandard) {
    if (!rule?.rateUp) return null;
    if (isStandard(record)) return 'lost';

    return guaranteed ? 'guaranteed' : 'won';
}

function rankStats(pulls, rank, rule, isStandard, higherRankTypes) {
    const history = [];
    let since = 0;
    let guaranteed = false;

    for (const record of pulls) {
        since++;

        if (record.rank_type !== rank.rankType) {
            if (rule?.resetByHigher && higherRankTypes.has(record.rank_type)) since = 0;

            continue;
        }

        const outcome = outcomeOf(record, rule, guaranteed, isStandard);

        guaranteed = outcome === 'lost';
        history.push({
            id: record.id,
            itemId: record.item_id,
            itemType: record.item_type,
            name: record.name,
            time: record.time,
            pity: since,
            outcome,
        });
        since = 0;
    }

    return {
        id: rank.id,
        label: rank.label,
        count: history.length,
        pityAvg: averagePity(history),
        current: since,
        guaranteed,
        won: history.filter((pull) => pull.outcome === 'won').length,
        lost: history.filter((pull) => pull.outcome === 'lost').length,
        history: history.reverse(),
    };
}

export function bannerStats(adapter, banner, records, isStandard = () => false) {
    const poolOf = adapter.poolOf ?? defaultPoolOf;
    const pulls = records.filter((record) => poolOf(record) === banner.gachaType);
    const ranks = adapter.ranks ?? [];

    return {
        total: pulls.length,
        ranks: ranks.map((rank, index) =>
            rankStats(
                pulls,
                rank,
                banner.pity?.[rank.id],
                isStandard,
                new Set(ranks.slice(0, index).map((higher) => higher.rankType)),
            ),
        ),
    };
}

export function pityTier(pity, { hard, soft }) {
    if (!hard) return null;
    if (pity >= (soft ?? hard * 0.8)) return 'high';

    return pity < hard * 0.6 ? 'low' : 'mid';
}

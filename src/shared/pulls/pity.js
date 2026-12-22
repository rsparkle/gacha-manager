import { featuredChanceAt } from './odds.js';
import { DEFAULT_TIMEZONE, countsAsPull, defaultPoolOf, nameKey, rankTypeOf, unixFromTime } from './pullProcessor.js';

export function averagePity(pulls) {
    const counted = pulls.filter((pull) => !pull.keepsPity);

    return counted.length ? counted.reduce((sum, pull) => sum + pull.pity, 0) / counted.length : null;
}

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
    if (!rule?.rateUp || rule.designated) return null;
    if (isStandard(record)) return 'lost';

    return guaranteed ? 'guaranteed' : 'won';
}

function nextRadiance(radiance, counter, outcome) {
    if (outcome === 'won') return radiance.afterWin[counter];
    if (outcome === 'lost') return Math.min(counter + 1, radiance.featured.length - 1);

    return counter;
}

function rankStats(pulls, rank, rule, isStandard, higherRankTypes, rankOf, timezone) {
    const history = [];
    const radianceFrom = rule?.radiance ? Date.parse(rule.radiance.since) / 1000 : null;
    let since = 0;
    let sinceFeatured = 0;
    let guaranteed = false;
    let radiance = rule?.radiance?.start ?? null;
    const guaranteedPeriods = new Set();

    for (const record of pulls) {
        since++;
        sinceFeatured++;

        const rankType = rankOf(record);

        if (rankType !== rank.rankType) {
            if (rule?.resetByHigher && higherRankTypes.has(rankType)) since = 0;

            continue;
        }

        const period = record.gacha_id ?? '';
        const special = Boolean(rule?.periodGuarantee) && !guaranteedPeriods.has(period);
        const rolled = special ? 'guaranteed' : outcomeOf(record, rule, guaranteed, isStandard);
        const tracksRadiance = radianceFrom !== null && unixFromTime(record.time, timezone) >= radianceFrom;
        const forced =
            rolled === 'won' &&
            ((rule.featuredHard && sinceFeatured >= rule.featuredHard) ||
                (tracksRadiance && rule.radiance.featured[radiance] >= 1));
        const outcome = forced ? 'guaranteed' : rolled;

        if (special) guaranteedPeriods.add(period);

        let winChance = null;

        if (rule?.offRate && (outcome === 'won' || outcome === 'lost')) {
            winChance = featuredChanceAt(rule, sinceFeatured);
        }

        if (tracksRadiance) {
            if (outcome === 'won' || outcome === 'lost') winChance = rule.radiance.featured[radiance];

            radiance = nextRadiance(rule.radiance, radiance, rolled);
        }

        if (!special) guaranteed = outcome === 'lost' && rule.guarantee !== false;

        history.push({
            id: record.id,
            itemId: record.item_id,
            itemType: record.item_type,
            name: record.name,
            time: record.time,
            pity: rule?.offRate ? sinceFeatured : since,
            keepsPity: Boolean(rule?.offRate) && outcome === 'lost',
            featuredPity: rule?.featuredHard ? sinceFeatured : null,
            outcome,
            winChance,
        });
        since = 0;

        if (outcome !== 'lost') sinceFeatured = 0;
    }

    return {
        id: rank.id,
        current: rule?.offRate ? sinceFeatured : since,
        featuredCurrent: rule?.featuredHard ? sinceFeatured : null,
        radiance,
        guaranteed,
        history: history.reverse(),
    };
}

export function bannerStats(adapter, banner, records, isStandard = () => false, timezone = DEFAULT_TIMEZONE) {
    const poolOf = adapter.poolOf ?? defaultPoolOf;
    const pulls = records.filter((record) => poolOf(record) === banner.gachaType && countsAsPull(adapter, record));
    const ranks = adapter.ranks ?? [];
    const rankOf = (record) => rankTypeOf(adapter, record);

    return {
        total: pulls.length,
        ranks: ranks.map((rank, index) =>
            rankStats(
                pulls,
                rank,
                banner.pity?.[rank.id],
                isStandard,
                new Set(ranks.slice(0, index).map((higher) => higher.rankType)),
                rankOf,
                timezone,
            ),
        ),
    };
}

export function pityTier(pity, { hard, soft }) {
    if (!hard) return null;
    if (pity >= (soft ?? hard * 0.8)) return 'high';

    return pity < hard * 0.6 ? 'low' : 'mid';
}

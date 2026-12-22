const ruleOf = (banner) => banner?.rule ?? banner?.pity?.top ?? null;

export const isCharacterType = (adapter, itemType) => adapter?.itemKinds?.[itemType] === 'character';

export const isLimited = (banner) => Boolean(banner?.limited) && !banner.oneTime;

export const holds = (banner, group) => banner?.group === group || banner?.group === 'both';

export function groupOf(banner, pull, adapter) {
    if (banner?.group !== 'both') return banner?.group ?? null;

    return !pull?.itemType || isCharacterType(adapter, pull.itemType) ? 'character' : 'weapon';
}

export const countsCoinFlips = (banner) => Boolean(ruleOf(banner)?.rateUp) && banner.coinFlips !== false;

export const mainBanner = (banners, group) => banners.find((banner) => banner.main && banner.group === group) ?? null;

export const pityCurveKey = (rule) =>
    [
        rule?.hard,
        rule?.soft,
        rule?.base,
        rule?.step,
        rule?.plateau,
        rule?.offRate,
        rule?.late?.from,
        rule?.late?.step,
    ].join('|');

export const sharesPity = (banner, main) => pityCurveKey(ruleOf(banner)) === pityCurveKey(ruleOf(main));

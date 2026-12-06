const PITY = {
    board: { top: { hard: 90, soft: 71, base: 0.0099, plateau: 0.1959 } },
    arc: { top: { hard: 60, featuredHard: 80, base: 0.03, rateUp: '25:75', guarantee: false }, mid: { hard: 10 } },
};

const RANKED_TYPES = new Set(['character', 'arc']);

const COSMETIC_SLOTS = { Glide: 'glider', vehicle: 'livery', character: 'outfit' };

export default {
    currency: { name: 'Annulith', perPull: 160, ticket: 'Solid Dice', paid: { name: 'Riftcrystals', rate: 1 } },
    copySymbols: { character: 'A', weapon: 'M' },
    pullNoun: 'rolls',
    badgeTitles: {
        veteran: ['Eibon Visitor', 'Eibon Hunter', 'Eibon Appraiser'],
    },
    uigfKey: 'nte',
    itemKinds: { character: 'character', arc: 'weapon' },
    isPull: (record) => !record.bonus,
    rankOf: (record) => (RANKED_TYPES.has(record.item_type) ? record.rank_type : ''),
    cosmeticSlots: [
        { id: 'glider', label: 'Glider' },
        { id: 'livery', label: 'Livery' },
        { id: 'outfit', label: 'Outfit' },
    ],
    cosmeticOf: ({ itemType, itemId }) => {
        const match = itemType === 'cosmetic' && /^Fashion_([A-Za-z]+)_(\d+)/.exec(itemId ?? '');
        const slot = match && COSMETIC_SLOTS[match[1]];

        return slot ? { owner: match[2], slot } : null;
    },
    standardPool: [
        'Reality Refuge',
        'Youthful Fantasy',
        "Good Boy's Grand Adventure",
        'Camellia Society',
        'Raging Flames',
    ],
    ranks: [
        { id: 'top', rankType: '5', label: 'S' },
        { id: 'mid', rankType: '4', label: 'A' },
    ],
    banners: [
        {
            id: 'limited',
            label: 'Limited Character Board',
            gachaType: 'Lottery_LimitedCharacter',
            group: 'character',
            main: true,
            limited: true,
            pity: PITY.board,
        },
        {
            id: 'arc',
            label: 'Arc Miracle Box',
            gachaType: 'Arc_MiracleBox',
            group: 'weapon',
            main: true,
            limited: true,
            multiOnly: true,
            ticket: 'Tri-Key',
            pity: PITY.arc,
        },
        {
            id: 'standard',
            label: 'Standard Board',
            gachaType: 'Lottery_Permanent',
            group: 'character',
            pity: PITY.board,
        },
    ],
};

import { timezoneForUid, unixFromTime } from '../pullProcessor.js';

const ITEM_TYPES = { character: 'Character', weapon: 'Weapon' };

const BANNER_KEYS = {
    301: 'wish-counter-character-event',
    302: 'wish-counter-weapon-event',
    500: 'wish-counter-chronicled',
    200: 'wish-counter-standard',
    100: 'wish-counter-beginners',
};

function nameFromSlug(slug) {
    return slug
        .split('_')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

function createIdGenerator(timezone) {
    const perSecond = new Map();

    return (time) => {
        const unix = unixFromTime(time, timezone);
        const index = perSecond.get(unix) ?? 0;

        perSecond.set(unix, index + 1);

        return `${unix}${String(index).padStart(9, '0')}`;
    };
}

function detect(data) {
    return Object.keys(data ?? {}).some((key) => key.startsWith('wish-counter-') && Array.isArray(data[key]?.pulls));
}

function read(data, { adapter, uid, servers }) {
    const fileUid = data['wish-uid'] ? String(data['wish-uid']) : uid;

    if (!fileUid) throw new Error('uid_required');

    const timezone = timezoneForUid(servers, fileUid);
    const nextId = createIdGenerator(timezone);
    const list = [];

    for (const banner of adapter.banners) {
        for (const pull of data[BANNER_KEYS[banner.gachaType]]?.pulls ?? []) {
            if (!pull?.time || !pull?.id) continue;

            list.push({
                id: nextId(pull.time),
                uigf_gacha_type: banner.gachaType,
                gacha_type: String(pull.code ?? banner.gachaType),
                item_id: '',
                name: nameFromSlug(pull.id),
                item_type: ITEM_TYPES[pull.type] ?? '',
                rank_type: '',
                count: '1',
                time: pull.time,
            });
        }
    }

    if (list.length === 0) throw new Error('no_pulls_found');

    return { uid: fileUid, timezone, lang: 'en-us', list };
}

export default { label: 'paimon.moe', url: 'https://paimon.moe', games: ['hk4e'], detect, read };

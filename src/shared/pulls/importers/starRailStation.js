import LZString from 'lz-string';
import { timeFromUnix, timezoneForUid } from '../pullProcessor.js';

const MAGIC = 'srs';
const STORE_SUFFIX = '_warp-v2';

function decode(text) {
    if (!text.startsWith(MAGIC)) return null;

    let data;

    try {
        data = JSON.parse(LZString.decompressFromUTF16(text.slice(MAGIC.length)));
    } catch {
        throw new Error('invalid_file');
    }

    if (!data || typeof data !== 'object') throw new Error('invalid_file');

    return data;
}

const warpStores = (data) => Object.entries(data?.data?.stores ?? {}).filter(([key]) => key.endsWith(STORE_SUFFIX));

function detect(data) {
    return warpStores(data).length > 0;
}

const storePulls = (store) =>
    Object.entries(store)
        .filter(([key, value]) => key.startsWith('items_') && Array.isArray(value))
        .flatMap(([, value]) => value);

function read(data, { uid, servers }) {
    if (!uid) throw new Error('uid_required');

    const suffix = String(uid).slice(-2);
    const pulls = warpStores(data)
        .map(([, store]) => storePulls(store))
        .find((list) => list.length > 0 && list.every((pull) => String(pull.uid).endsWith(suffix)));

    if (!pulls) throw new Error('profile_not_found');

    const timezone = timezoneForUid(servers, String(uid));

    return {
        uid: String(uid),
        timezone,
        lang: 'en-us',
        list: pulls.map((pull) => ({
            id: String(pull.uid),
            item_id: String(pull.itemId),
            name: '',
            item_type: '',
            rank_type: String(pull.rarity),
            count: '1',
            time: timeFromUnix(pull.timestamp, timezone),
            gacha_type: String(pull.gachaType),
            gacha_id: String(pull.gachaId ?? ''),
        })),
    };
}

export default {
    label: 'Star Rail Station',
    url: 'https://starrailstation.com',
    games: ['hkrpg'],
    extensions: ['.dat'],
    decode,
    detect,
    read,
};

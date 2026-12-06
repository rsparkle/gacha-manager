import { timeFromUnix, timezoneForUid } from '../pullProcessor.js';

const STORE = '0';

const GAMES = {
    nap: { game: 'zzz', gachaTypes: { 1001: '1', 2001: '2', 3001: '3', 5001: '5', 12001: '102', 13001: '103' } },
};

function detect(data) {
    return typeof data?.game === 'string' && Boolean(data?.data?.profiles);
}

const profilePulls = (profile) => Object.values(profile.stores?.[STORE]?.items ?? {}).flat();

function pickProfile(data, uid) {
    const profiles = Object.values(data.data.profiles).filter((profile) => profilePulls(profile).length > 0);

    return (
        profiles.find((profile) => String(profile.bindUid) === uid) ??
        profiles.find((profile) => profile.id === data.data.curProfileId) ??
        profiles[0]
    );
}

function read(data, { adapter, uid, servers }) {
    const game = GAMES[adapter.uigfKey];

    if (!game || data.game !== game.game) throw new Error('unsupported_file');

    const profile = pickProfile(data, uid);

    if (!profile) throw new Error('no_pulls_found');

    const fileUid = profile.bindUid ? String(profile.bindUid) : uid;

    if (!fileUid) throw new Error('uid_required');

    const timezone = timezoneForUid(servers, fileUid);

    return {
        uid: fileUid,
        timezone,
        lang: 'en-us',
        list: profilePulls(profile).map((pull) => ({
            id: String(pull.uid),
            item_id: String(pull.id),
            name: '',
            item_type: '',
            rank_type: String(pull.rarity),
            count: '1',
            time: timeFromUnix(pull.timestamp, timezone),
            gacha_type: game.gachaTypes[pull.gachaType] ?? String(pull.gachaType),
            gacha_id: String(pull.gacha ?? ''),
        })),
    };
}

export default { label: 'rng.moe', url: 'https://rng.moe', games: Object.keys(GAMES), detect, read };

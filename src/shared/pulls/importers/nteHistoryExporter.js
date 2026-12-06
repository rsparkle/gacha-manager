import { unixFromTime } from '../pullProcessor.js';

const FORMAT = 'nte-history-export';
const MAX_ORDINAL = 999999999;
const RANK_TYPES = { S: '5', A: '4', B: '3' };
const BONUS_EVERY = 10;
const REGION_SERVERS = { NA_SA: 'America', EU: 'Europe', AS: 'Asia', SE: 'SEA' };

function detect(data) {
    return data?.format === FORMAT;
}

const ordinalOf = (record) => Number(record.timestamp_group_ordinal ?? 0);

function recordId(record) {
    return `${unixFromTime(record.timestamp)}${String(MAX_ORDINAL - ordinalOf(record)).padStart(9, '0')}`;
}

const isFreeReward = (record) =>
    record.result_type === 'points_gift' &&
    (record.reward_rank ?? 'A') === 'A' &&
    (record.reward_type === 'character' || record.reward_type === 'arc');

function toRecord(record, bannerId, bonus) {
    return {
        id: recordId(record),
        gacha_type: record.pool_group_id ?? bannerId,
        item_id: record.reward_id ?? '',
        name: record.reward_name ?? '',
        item_type: record.reward_type ?? '',
        rank_type: RANK_TYPES[record.reward_rank] ?? '',
        count: String(record.quantity ?? 1),
        time: record.timestamp,
        ...(record.result_type && { result_type: record.result_type, roll_result: String(record.roll_result ?? '') }),
        ...(bonus && { bonus: true }),
    };
}

function chronological(records) {
    return records
        .filter((record) => record?.timestamp)
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp) || ordinalOf(b) - ordinalOf(a));
}

function bonusesFrom(records, offset) {
    const bonuses = new Set();
    let pulls = offset;
    let owed = false;
    let misses = 0;

    for (const record of records) {
        if (record.result_type === 'chase_reward') {
            bonuses.add(record);
            continue;
        }

        if (owed) {
            owed = false;

            if (isFreeReward(record)) {
                bonuses.add(record);
                continue;
            }

            misses++;
        }

        pulls++;
        owed = pulls % BONUS_EVERY === 0;
    }

    return { bonuses, misses };
}

function findBonuses(records) {
    return Array.from({ length: BONUS_EVERY }, (_, offset) => bonusesFrom(records, offset)).reduce((best, run) =>
        run.misses < best.misses ? run : best,
    ).bonuses;
}

function toRecords(records, bannerId) {
    const ordered = chronological(records);
    const bonuses = findBonuses(ordered);

    return ordered.map((record) => toRecord(record, bannerId, bonuses.has(record)));
}

function read(data, { servers } = {}) {
    if (data.format_version !== 1) throw new Error('unsupported_export_version');

    const uid = data.user_uid ? String(data.user_uid) : null;

    if (!uid) throw new Error('uid_required');

    const list = toRecords(data.records ?? [], data.banner?.id);

    if (list.length === 0) throw new Error('no_pulls_found');

    return { uid, timezone: servers?.[REGION_SERVERS[data.account_region]]?.utc_offset, lang: 'en-us', list };
}

export default {
    label: "Golumpa's nte-exporter",
    url: 'https://github.com/Golumpa/nte-exporter',
    games: ['nte'],
    detect,
    read,
};

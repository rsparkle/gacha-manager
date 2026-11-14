import { unixFromTime } from '../pullProcessor.js';

const FORMAT = 'nte-history-export';
const MAX_ORDINAL = 999999999;
const RANK_TYPES = { S: '5', A: '4', B: '3' };

function detect(data) {
    return data?.format === FORMAT;
}

function recordId(record) {
    const ordinal = Number(record.timestamp_group_ordinal ?? 0);

    return `${unixFromTime(record.timestamp)}${String(MAX_ORDINAL - ordinal).padStart(9, '0')}`;
}

function toRecord(record, bannerId) {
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
    };
}

function read(data) {
    if (data.format_version !== 1) throw new Error('unsupported_file_version');

    const uid = data.user_uid ? String(data.user_uid) : null;

    if (!uid) throw new Error('uid_required');

    const list = (data.records ?? [])
        .filter((record) => record?.timestamp)
        .map((record) => toRecord(record, data.banner?.id))
        .reverse();

    if (list.length === 0) throw new Error('no_pulls_found');

    return { uid, lang: 'en-us', list };
}

export default { label: 'NTE History Exporter', games: ['nte'], detect, read };

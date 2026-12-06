import { serverForUid } from '../gameData.js';

export const UIGF_VERSION = 'v4.2';

export const DEFAULT_TIMEZONE = 8;

export function timezoneForUid(servers, uid) {
    return servers?.[serverForUid(servers, uid)]?.utc_offset ?? DEFAULT_TIMEZONE;
}

function compareIds(a, b) {
    const x = BigInt(a);
    const y = BigInt(b);

    return x < y ? -1 : x > y ? 1 : 0;
}

export function unixFromTime(time, timezone = 0) {
    const [date, clock] = time.split(' ');
    const [year, month, day] = date.split('-').map(Number);
    const [hours, minutes, seconds] = clock.split(':').map(Number);

    return Date.UTC(year, month - 1, day, hours - timezone, minutes, seconds) / 1000;
}

export function timeFromUnix(ms, timezone = 0) {
    return new Date(ms + timezone * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
}

export function parseUigfData(adapter, data, preferredUid) {
    if (!/^v4\.\d+$/.test(data?.info?.version ?? '')) {
        throw new Error(adapter.source === 'hoyo' ? 'unsupported_uigf_version' : 'unsupported_file');
    }

    const entries = data[adapter.uigfKey] ?? [];
    const entry = entries.find((candidate) => String(candidate.uid) === preferredUid) ?? entries[0];

    if (!entry?.list?.length) throw new Error('no_pulls_found');

    return {
        uid: String(entry.uid),
        timezone: entry.timezone,
        lang: entry.lang ?? 'en-us',
        list: entry.list,
    };
}

export function nameKey(name) {
    return String(name ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
}

export const defaultPoolOf = (record) => record.gacha_type;

export const countsAsPull = (adapter, record) => adapter?.isPull?.(record) ?? true;

export const rankTypeOf = (adapter, record) => adapter?.rankOf?.(record) ?? record.rank_type;

function countBy(records, key) {
    const counts = new Map();

    for (const record of records) {
        const id = key(record);

        counts.set(id, (counts.get(id) ?? 0) + 1);
    }

    return counts;
}

export function mergeRecords(existing, incoming, poolOf = defaultPoolOf) {
    const signature = (record) => `${poolOf(record)}|${record.time}|${nameKey(record.name)}`;
    const ids = new Set(existing.map((record) => record.id));
    const existingCounts = countBy(existing, signature);
    const seenCounts = new Map();
    const merged = [...existing];

    for (const record of incoming) {
        const key = signature(record);
        const seen = seenCounts.get(key) ?? 0;

        seenCounts.set(key, seen + 1);

        if (ids.has(record.id) || seen < (existingCounts.get(key) ?? 0)) continue;

        ids.add(record.id);
        merged.push(record);
    }

    return merged.sort((a, b) => a.time.localeCompare(b.time) || compareIds(a.id, b.id));
}

const safePart = (value) => String(value).replace(/[^A-Za-z0-9-]+/g, '-');

export function pullsFileName(abbr, uid) {
    return `${safePart(abbr)}_${safePart(uid)}.json`;
}

import { PULL_ADAPTERS } from './index.js';
import { UIGF_VERSION, mergeRecords, pullsFileName, timezoneForUid } from './pullProcessor.js';

export function createPullService({ storage, appVersion, getAbbr, sources = null }) {
    const files = new Map();

    const validTz = (tz) => (tz != null && tz !== 0 ? tz : null);

    function adapterFor(gameName) {
        const adapter = PULL_ADAPTERS[gameName];

        if (!adapter) throw new Error('unsupported_game');

        return adapter;
    }

    function fileFor(gameName, uid) {
        return pullsFileName(getAbbr(gameName) ?? gameName, uid);
    }

    function readFile(name) {
        if (!files.has(name)) files.set(name, storage.read(name));

        return files.get(name);
    }

    function writeFile(name, data) {
        storage.write(name, data);
        files.set(name, data);
    }

    function readEntry(gameName, uid) {
        const data = readFile(fileFor(gameName, uid));
        const entry = data?.[adapterFor(gameName).uigfKey]?.find((candidate) => String(candidate.uid) === String(uid));

        return entry ? { data, entry } : null;
    }

    function getPulls({ gameName, uid }) {
        if (!uid) return null;

        const found = readEntry(gameName, uid);

        if (!found) return null;

        return {
            ...found.entry,
            uid,
            importedAt: Number(found.data.info?.export_timestamp) * 1000 || null,
        };
    }

    function savePulls({ gameName, entry, servers }) {
        const { uigfKey, poolOf } = adapterFor(gameName);
        const uid = String(entry.uid);
        const existing = readEntry(gameName, uid)?.entry;
        const existingList = existing?.list ?? [];
        const list = mergeRecords(existingList, entry.list, poolOf);

        writeFile(fileFor(gameName, uid), {
            info: {
                export_timestamp: Math.floor(Date.now() / 1000),
                export_app: 'Gacha Manager',
                export_app_version: appVersion,
                version: UIGF_VERSION,
            },
            [uigfKey]: [
                {
                    uid,
                    timezone: validTz(entry.timezone) ?? validTz(existing?.timezone) ?? timezoneForUid(servers, uid),
                    lang: entry.lang ?? existing?.lang ?? 'en-us',
                    list,
                },
            ],
        });

        return { uid, added: list.length - existingList.length, total: list.length };
    }

    function sourceFor(gameName) {
        const adapter = adapterFor(gameName);

        if (!sources) throw new Error('cache_desktop_only');

        const source = sources[adapter.source];

        if (!source) throw new Error('unsupported_game');

        return { adapter, source };
    }

    const links = new Map();

    async function findPullsOwner({ gameName, uid }) {
        const { adapter, source } = sourceFor(gameName);
        const link = await source.findLink(adapter, uid);

        links.set(gameName, link);

        return link.owner;
    }

    async function fetchFrom({ adapter, source }, { gameName, uid }, onProgress) {
        const link = links.get(gameName) ?? (await source.findLink(adapter, uid));

        links.delete(gameName);

        const owner = link.owner ?? uid;
        const knownIds = new Set(getPulls({ gameName, uid: owner })?.list.map((record) => String(record.id)));

        return source.fetchPulls(adapter, { url: link.url, uid: owner, knownIds }, onProgress);
    }

    function fetchPulls(query, onProgress) {
        return fetchFrom(sourceFor(query.gameName), query, onProgress);
    }

    function exportPulls({ gameName, uid }) {
        const found = uid ? readEntry(gameName, uid) : null;

        if (!found) return null;

        return { fileName: fileFor(gameName, uid), text: JSON.stringify(found.data, null, 2) };
    }

    return {
        getPulls,
        savePulls,
        findPullsOwner,
        fetchPulls,
        exportPulls,
    };
}

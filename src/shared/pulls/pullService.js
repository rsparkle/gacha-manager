import { PULL_ADAPTERS } from './index.js';
import { UIGF_VERSION, mergeRecords, pullsFileName } from './pullProcessor.js';

export function createPullService({ storage, appVersion, getAbbr, sources = null }) {
    const files = new Map();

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
        const entry = data?.[adapterFor(gameName).uigfKey]?.find((candidate) => String(candidate.uid) === uid);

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

    function savePulls({ gameName, entry }) {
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
                    timezone: entry.timezone ?? existing?.timezone ?? 0,
                    lang: entry.lang ?? existing?.lang ?? 'en-us',
                    list,
                },
            ],
        });

        return { uid, added: list.length - existingList.length, total: list.length };
    }

    function fetchPulls({ gameName, uid }, onProgress) {
        const adapter = adapterFor(gameName);

        if (!sources) throw new Error('cache_desktop_only');

        const source = sources[adapter.source];

        if (!source) throw new Error('unsupported_game');

        const knownIds = new Set(getPulls({ gameName, uid })?.list.map((record) => String(record.id)));

        return source.fetchPulls(adapter, { uid, knownIds }, onProgress);
    }

    function exportPulls({ gameName, uid }) {
        const found = uid ? readEntry(gameName, uid) : null;

        if (!found) return null;

        return { fileName: fileFor(gameName, uid), text: JSON.stringify(found.data, null, 2) };
    }

    return {
        getPulls,
        savePulls,
        fetchPulls,
        exportPulls,
    };
}

import { PULL_ADAPTERS } from '../../shared/pulls/index.js';
import { FILE_IMPORTERS } from '../../shared/pulls/importers/index.js';
import { mergeRecords, parseUigfData } from '../../shared/pulls/pullProcessor.js';

function parseJson(text) {
    try {
        return JSON.parse(text);
    } catch {
        throw new Error('invalid_file');
    }
}

function parseFile(text) {
    for (const importer of FILE_IMPORTERS) {
        const data = importer.decode?.(text);

        if (data) return data;
    }

    return parseJson(text);
}

function readData(adapter, data, uid, servers) {
    const importer = FILE_IMPORTERS.find((candidate) => candidate.detect(data));

    if (!importer) return parseUigfData(adapter, data, uid);
    if (!importer.games.includes(adapter.uigfKey)) throw new Error('unsupported_file');

    return importer.read(data, { adapter, uid, servers });
}

export async function readPullsFiles(files, { gameName, uid, servers }) {
    const adapter = PULL_ADAPTERS[gameName];

    if (!adapter) throw new Error('unsupported_game');

    const entries = [];

    for (const file of files) entries.push(readData(adapter, parseFile(await file.text()), uid, servers));

    const [first] = entries;

    if (!first) throw new Error('no_pulls_found');
    if (entries.some((entry) => entry.uid !== first.uid)) throw new Error('mixed_uids');

    return {
        ...first,
        list: entries.reduce((list, entry) => mergeRecords(list, entry.list, adapter.poolOf), []),
    };
}

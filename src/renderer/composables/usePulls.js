import { ref } from 'vue';
import platform from '#platform';
import { readPullsFiles } from '../lib/pullsFile.js';
import { resolveItems } from '../../shared/pulls/items.js';

const pulls = ref(null);
const importProgress = ref(null);

let loadId = 0;

async function itemsFor(gameName) {
    try {
        return await platform.items.get(gameName);
    } catch (err) {
        console.error('Failed to load items:', err);
        return null;
    }
}

const withItems = (entry, gameItems) => (entry ? { ...entry, list: resolveItems(entry.list, gameItems) } : entry);

async function loadPulls({ gameName, uid }) {
    const request = ++loadId;

    if (!gameName || !uid) {
        pulls.value = null;
        return;
    }

    try {
        const [entry, gameItems] = await Promise.all([platform.pulls.get({ gameName, uid }), itemsFor(gameName)]);

        if (request !== loadId) return;

        pulls.value = withItems(entry, gameItems);
    } catch (err) {
        if (request !== loadId) return;

        console.error('Failed to load pulls:', err);
        pulls.value = null;
    }
}

async function readSource({ source, gameName, uid, files, servers }) {
    if (source === 'file') return readPullsFiles(files, { gameName, uid, servers });

    const stopListening = platform.pulls.onImportProgress((progress) => {
        importProgress.value = progress;
    });

    try {
        return await platform.pulls.fetch({ gameName, uid });
    } finally {
        stopListening();
        importProgress.value = null;
    }
}

async function fetchPulls(payload) {
    const [entry, gameItems] = await Promise.all([readSource(payload), itemsFor(payload.gameName)]);

    return withItems(entry, gameItems);
}

function savePulls(payload) {
    return platform.pulls.save(payload);
}

function exportPulls(query) {
    return platform.pulls.exportToFile(query);
}

export function usePulls() {
    return {
        pulls,
        importProgress,
        loadPulls,
        fetchPulls,
        savePulls,
        exportPulls,
    };
}

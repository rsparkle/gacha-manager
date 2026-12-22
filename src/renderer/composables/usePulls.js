import { ref, shallowRef } from 'vue';
import platform from '#platform';
import { readPullsFiles } from '../lib/pullsFile.js';
import { resolveItems } from '../../shared/pulls/items.js';

const pulls = shallowRef(null);
const importProgress = ref(null);

const pendingItems = new Map();

let loadId = 0;
let shown = null;

async function loadItems(gameName) {
    try {
        return await platform.items.get(gameName);
    } catch (err) {
        console.error('Failed to load items:', err);
        return null;
    } finally {
        pendingItems.delete(gameName);
    }
}

function itemsFor(gameName) {
    if (!pendingItems.has(gameName)) pendingItems.set(gameName, loadItems(gameName));

    return pendingItems.get(gameName);
}

const withItems = (entry, gameItems) => (entry ? { ...entry, list: resolveItems(entry.list, gameItems) } : entry);

async function getPulls({ gameName, uid }) {
    const [entry, gameItems] = await Promise.all([platform.pulls.get({ gameName, uid }), itemsFor(gameName)]);

    return withItems(entry, gameItems);
}

async function loadPulls({ gameName, uid }) {
    const request = ++loadId;

    shown = { gameName, uid };

    if (!gameName || !uid) {
        pulls.value = null;
        return;
    }

    try {
        const entry = await getPulls({ gameName, uid });

        if (request !== loadId) return;

        pulls.value = entry;
    } catch (err) {
        if (request !== loadId) return;

        console.error('Failed to load pulls:', err);
        pulls.value = null;
    }
}

async function reloadPulls({ gameName, uid }) {
    if (shown?.gameName === gameName && shown.uid === uid) await loadPulls(shown);
}

async function readSource({ source, gameName, uid, files, list, servers }) {
    if (source === 'file') return readPullsFiles(files, { gameName, uid, servers });
    if (source === 'paste') return { uid: String(uid), timezone: null, lang: 'en-us', list };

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

function findPullsOwner(query) {
    return platform.pulls.findOwner(query);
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
        getPulls,
        loadPulls,
        reloadPulls,
        findPullsOwner,
        fetchPulls,
        savePulls,
        exportPulls,
    };
}

import { itemsPath } from '../gameData.js';
import { assetUrl, fetchJson } from '../remote.js';
import { nameKey } from './pullProcessor.js';

const fetchItems = (abbr) => fetchJson(assetUrl(itemsPath(abbr)));

async function readItemsFile(read, abbr) {
    const data = await read(abbr);

    if (!data?.items) throw new Error('Invalid items file');

    return data;
}

export function createItemsLoader({ readCache, writeCache, readSource = fetchItems }) {
    const loaded = new Map();

    async function fetchFresh(abbr) {
        const data = await readItemsFile(readSource, abbr);

        try {
            await writeCache(abbr, data);
        } catch (err) {
            console.error('Failed to cache items:', err);
        }

        return data.items;
    }

    async function load(abbr) {
        let cached;

        try {
            cached = await readItemsFile(readCache, abbr);
        } catch {
            return fetchFresh(abbr).catch(() => null);
        }

        fetchFresh(abbr)
            .then((items) => loaded.set(abbr, Promise.resolve(items)))
            .catch(() => {});

        return cached.items;
    }

    function get(abbr) {
        if (!abbr) return Promise.resolve(null);

        const key = abbr.toLowerCase();

        if (!loaded.has(key)) {
            loaded.set(
                key,
                load(key).then((items) => {
                    if (!items) loaded.delete(key);

                    return items;
                }),
            );
        }

        return loaded.get(key);
    }

    return { get };
}

const indexes = new WeakMap();

function createItemIndex(items) {
    const byName = new Map();

    for (const [id, item] of Object.entries(items)) {
        const key = nameKey(item.name);

        if (key && !byName.has(key)) byName.set(key, { id, ...item });
    }

    return {
        byId: (id) => (id && items[id] ? { id: String(id), ...items[id] } : null),
        byName: (name) => byName.get(nameKey(name)) ?? null,
    };
}

function indexFor(items) {
    if (!indexes.has(items)) indexes.set(items, createItemIndex(items));

    return indexes.get(items);
}

const UNKNOWN_ITEM = 'Unknown item';

const isNameless = (name) => !name || name === 'UNKNOWN';

export const itemInitials = (name) =>
    String(name ?? '').startsWith(UNKNOWN_ITEM) ? '?' : String(name ?? '?').slice(0, 2);

export function resolveItems(list, items) {
    const index = items ? indexFor(items) : null;

    return list.map((record) => {
        const item = index && (index.byId(record.item_id) ?? index.byName(record.name));

        if (!item) {
            return isNameless(record.name) && record.item_id
                ? { ...record, name: `${UNKNOWN_ITEM} #${record.item_id}` }
                : record;
        }

        return {
            ...record,
            item_id: record.item_id || item.id,
            name: item.name,
            item_type: item.item_type || record.item_type,
            rank_type: record.rank_type || item.rank_type,
        };
    });
}

const ICON_FOLDERS = { character: 'characters', weapon: 'weapons', bangboo: 'bangboos' };

export function iconFile(adapter, abbr, { itemId, itemType }) {
    const folder = ICON_FOLDERS[adapter?.itemKinds?.[itemType]];

    if (!folder || !itemId || !abbr) return null;

    return `icons/${abbr.toLowerCase()}/${folder}/${itemId}.webp`;
}

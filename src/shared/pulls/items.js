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

function createItemIndex(items) {
    const byName = new Map(Object.entries(items).map(([id, item]) => [nameKey(item.name), { id, ...item }]));

    return {
        byId: (id) => (id && items[id] ? { id: String(id), ...items[id] } : null),
        byName: (name) => byName.get(nameKey(name)) ?? null,
    };
}

export function resolveItems(list, items) {
    if (!items) return list;

    const index = createItemIndex(items);

    return list.map((record) => {
        const item = index.byId(record.item_id) ?? index.byName(record.name);

        if (!item) return record;

        return {
            ...record,
            item_id: record.item_id || item.id,
            name: item.name,
            item_type: record.item_type || item.item_type,
            rank_type: record.rank_type || item.rank_type,
        };
    });
}

export function iconFile(adapter, abbr, { itemId, itemType }) {
    const folder = adapter?.iconFolders?.[itemType];

    if (!folder || !itemId || !abbr) return null;

    return `icons/${abbr.toLowerCase()}/${folder}/${itemId}.png`;
}

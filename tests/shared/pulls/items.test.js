import { describe, expect, it, vi } from 'vitest';
import { createItemsLoader, iconFile, resolveItems } from '../../../src/shared/pulls/items.js';
import { PULL_ADAPTERS } from '../../../src/shared/pulls/index.js';
import paimonMoe from '../../../src/shared/pulls/importers/paimonMoe.js';

const ITEMS = {
    11502: { name: 'Skyward Blade', rank_type: '5', item_type: 'Weapon' },
    13415: { name: '"The Catch"', rank_type: '4', item_type: 'Weapon' },
    13505: { name: 'Primordial Jade Winged-Spear', rank_type: '5', item_type: 'Weapon' },
    15502: { name: "Amos' Bow", rank_type: '5', item_type: 'Weapon' },
    12426: { name: '"Ultimate Overlord\'s Mega Magic Sword"', rank_type: '4', item_type: 'Weapon' },
    10000016: { name: 'Diluc', rank_type: '5', item_type: 'Character' },
    10000052: { name: 'Raiden Shogun', rank_type: '5', item_type: 'Character' },
};

const genshin = PULL_ADAPTERS['Genshin Impact'];

describe('createItemsLoader', () => {
    const file = { game: 'gi', items: ITEMS };

    it('loads from the source and caches it', async () => {
        const writeCache = vi.fn();
        const readSource = vi.fn(async () => file);
        const loader = createItemsLoader({ readSource, readCache: vi.fn(), writeCache });

        expect(await loader.get('GI')).toEqual(ITEMS);
        expect(readSource).toHaveBeenCalledWith('gi');
        expect(writeCache).toHaveBeenCalledWith('gi', file);
    });

    it('loads once per session', async () => {
        const readSource = vi.fn(async () => file);
        const loader = createItemsLoader({ readSource, readCache: vi.fn(), writeCache: vi.fn() });

        await loader.get('gi');
        await loader.get('GI');

        expect(readSource).toHaveBeenCalledTimes(1);
    });

    it('uses the cache first and refreshes it in the background', async () => {
        const fresh = { game: 'gi', items: { 1: { name: 'New' } } };
        const writeCache = vi.fn();
        const readSource = vi.fn(async () => fresh);
        const loader = createItemsLoader({ readSource, readCache: async () => file, writeCache });

        expect(await loader.get('gi')).toEqual(ITEMS);

        await vi.waitFor(async () => expect(await loader.get('gi')).toEqual(fresh.items));

        expect(writeCache).toHaveBeenCalledWith('gi', fresh);
    });

    it('falls back to the cache when the source fails', async () => {
        const readCache = vi.fn(async () => file);
        const loader = createItemsLoader({
            readSource: async () => {
                throw new Error('offline');
            },
            readCache,
            writeCache: vi.fn(),
        });

        expect(await loader.get('gi')).toEqual(ITEMS);
        expect(readCache).toHaveBeenCalledWith('gi');
    });

    it('falls back to the cache when the source is invalid', async () => {
        const loader = createItemsLoader({
            readSource: async () => ({ nope: true }),
            readCache: async () => file,
            writeCache: vi.fn(),
        });

        expect(await loader.get('gi')).toEqual(ITEMS);
    });

    it('still returns items when caching fails', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const loader = createItemsLoader({
            readSource: async () => file,
            readCache: vi.fn(),
            writeCache: () => {
                throw new Error('disk full');
            },
        });

        expect(await loader.get('gi')).toEqual(ITEMS);

        error.mockRestore();
    });

    it('returns null and retries later when nothing is available', async () => {
        const readSource = vi.fn(async () => {
            throw new Error('offline');
        });
        const loader = createItemsLoader({
            readSource,
            readCache: async () => {
                throw new Error('missing');
            },
            writeCache: vi.fn(),
        });

        expect(await loader.get('gi')).toBeNull();
        expect(await loader.get('gi')).toBeNull();
        expect(readSource).toHaveBeenCalledTimes(2);
    });

    it('returns null without an abbreviation', async () => {
        const readSource = vi.fn();
        const loader = createItemsLoader({ readSource, readCache: vi.fn(), writeCache: vi.fn() });

        expect(await loader.get(undefined)).toBeNull();
        expect(readSource).not.toHaveBeenCalled();
    });
});

describe('resolveItems', () => {
    it('fixes paimon.moe pulls from their slugs', () => {
        const { list } = paimonMoe.read(
            {
                'wish-uid': '700000001',
                'wish-counter-weapon-event': {
                    pulls: [
                        { type: 'weapon', id: 'primordial_jade_wingedspear', time: '2026-01-01 10:00:00' },
                        { type: 'weapon', id: 'amos_bow', time: '2026-01-01 10:00:01' },
                        { type: 'weapon', id: 'the_catch', time: '2026-01-01 10:00:02' },
                        { type: 'weapon', id: 'ultimate_overlords_mega_magic_sword', time: '2026-01-01 10:00:03' },
                    ],
                },
            },
            { adapter: genshin },
        );

        expect(resolveItems(list, ITEMS).map((r) => [r.item_id, r.name, r.rank_type])).toEqual([
            ['13505', 'Primordial Jade Winged-Spear', '5'],
            ['15502', "Amos' Bow", '5'],
            ['13415', '"The Catch"', '4'],
            ['12426', '"Ultimate Overlord\'s Mega Magic Sword"', '4'],
        ]);
    });

    it('fills the empty item_id of game records by name', () => {
        const record = { id: '1', item_id: '', name: 'Raiden Shogun', item_type: 'Character', rank_type: '5' };

        expect(resolveItems([record], ITEMS)[0]).toEqual({ ...record, item_id: '10000052' });
    });

    it('prefers the item_id over the name', () => {
        const record = { id: '1', item_id: '11502', name: 'Skyward Blade (old name)', item_type: '', rank_type: '' };

        expect(resolveItems([record], ITEMS)[0]).toMatchObject({
            name: 'Skyward Blade',
            item_type: 'Weapon',
            rank_type: '5',
        });
    });

    it('keeps the type and rank the record already has', () => {
        const record = { id: '1', item_id: '', name: 'Diluc', item_type: 'Avatar', rank_type: '9' };

        expect(resolveItems([record], ITEMS)[0]).toMatchObject({
            item_id: '10000016',
            item_type: 'Avatar',
            rank_type: '9',
        });
    });

    it('leaves unknown items and missing dictionaries alone', () => {
        const record = { id: '1', item_id: '', name: 'Someone New', item_type: '', rank_type: '' };

        expect(resolveItems([record], ITEMS)[0]).toBe(record);
        expect(resolveItems([record], null)[0]).toBe(record);
    });
});

describe('iconFile', () => {
    it('builds the path from the adapter folders and the item id', () => {
        expect(iconFile(genshin, 'GI', { itemId: '11502', itemType: 'Weapon' })).toBe('icons/gi/weapons/11502.png');
        expect(iconFile(genshin, 'GI', { itemId: '10000016', itemType: 'Character' })).toBe(
            'icons/gi/characters/10000016.png',
        );
    });

    it('returns null without an id, folder or abbreviation', () => {
        expect(iconFile(genshin, 'GI', { itemId: '', itemType: 'Weapon' })).toBeNull();
        expect(iconFile(genshin, 'GI', { itemId: '1', itemType: 'Bangboo' })).toBeNull();
        expect(iconFile(genshin, undefined, { itemId: '1', itemType: 'Weapon' })).toBeNull();
        expect(iconFile(PULL_ADAPTERS['Neverness To Everness'], 'NTE', { itemId: '1', itemType: 'arc' })).toBeNull();
    });
});

import { ref } from 'vue';
import platform from '#platform';
import { slugify } from '../../shared/format.js';

const urls = new Map();

export const iconsVersion = ref(0);

async function resolve(file) {
    const url = await platform.images.getUrl(file).catch(() => null);

    if (!url) urls.delete(file);

    return url;
}

export function iconUrl(file) {
    if (!urls.has(file)) urls.set(file, resolve(file));

    return urls.get(file);
}

export const gameIconUrl = (name) => iconUrl(`games/${slugify(name)}_icon.webp`);

export function clearIconUrls() {
    urls.clear();
    iconsVersion.value++;
}

platform.images.onUpdated?.(clearIconUrls);

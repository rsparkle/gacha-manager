import { onBeforeUnmount, watch } from 'vue';
import { NETWORK_RETRY_MS } from '../../shared/remote.js';
import { iconUrl, iconsVersion } from '../lib/iconUrls.js';

const IDLE_MS = 5 * 60 * 1000;
const SWEEP_MS = 60 * 1000;

const images = new Map();
const listeners = new Set();
let sweeper = null;

function release(entry) {
    entry.image?.close?.();
    entry.image = null;
}

watch(iconsVersion, () => {
    images.clear();
    for (const listener of listeners) listener();
});

function sweep() {
    const cutoff = Date.now() - IDLE_MS;

    for (const [key, entry] of images) {
        if (entry.usedAt >= cutoff) continue;

        release(entry);
        images.delete(key);
    }

    if (!images.size) {
        clearInterval(sweeper);
        sweeper = null;
    }
}

async function shrink(image, size) {
    if (!size || typeof createImageBitmap !== 'function') return image;

    const side = Math.min(image.naturalWidth, image.naturalHeight);

    try {
        return await createImageBitmap(
            image,
            (image.naturalWidth - side) / 2,
            (image.naturalHeight - side) / 2,
            side,
            side,
            { resizeWidth: size, resizeHeight: size, resizeQuality: 'high' },
        );
    } catch {
        return image;
    }
}

function load(key, file, size) {
    const entry = { image: null, retryAt: Infinity, usedAt: Date.now() };

    images.set(key, entry);
    sweeper ??= setInterval(sweep, SWEEP_MS);

    iconUrl(file).then((url) => {
        if (!url) {
            entry.retryAt = Date.now() + NETWORK_RETRY_MS;
            return;
        }

        const image = new Image();

        image.crossOrigin = 'anonymous';
        image.onerror = () => {
            entry.retryAt = Date.now() + NETWORK_RETRY_MS;
        };
        image.onload = async () => {
            const ready = await shrink(image, size);

            if (images.get(key) !== entry) {
                ready.close?.();
                return;
            }

            entry.image = ready;
            for (const listener of listeners) listener();
        };
        image.src = url;
    });

    return entry;
}

export function useIconCache(onLoad, { size = null } = {}) {
    if (onLoad) {
        listeners.add(onLoad);
        onBeforeUnmount(() => listeners.delete(onLoad));
    }

    const get = (file) => {
        if (!file) return null;

        const key = size ? `${file}@${size}` : file;
        const cached = images.get(key);
        const entry = cached && Date.now() < cached.retryAt ? cached : load(key, file, size);

        entry.usedAt = Date.now();

        return entry.image;
    };

    return { get };
}

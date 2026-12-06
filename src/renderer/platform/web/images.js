import { createAssetDownloader } from '../../../shared/assetDownloader.js';
import { assetUrl } from '../../../shared/remote.js';

export function createImageResolver() {
    const download = createAssetDownloader();
    const found = new Set();
    const pending = new Map();

    async function check(file) {
        const exists = await download(file, async (response) => {
            await response.blob();

            return true;
        });

        if (!exists) return null;

        found.add(file);

        return assetUrl(file);
    }

    return async function getUrl(file) {
        if (typeof file !== 'string' || file.length === 0) {
            throw new Error('Invalid filename');
        }

        if (found.has(file)) return assetUrl(file);

        if (!pending.has(file)) {
            pending.set(
                file,
                check(file).finally(() => pending.delete(file)),
            );
        }

        return pending.get(file);
    };
}

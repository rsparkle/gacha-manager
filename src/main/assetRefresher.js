import { createHash } from 'node:crypto';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { resolveInside } from './safePath.js';

const HASH_LENGTH = 12;

export const hashAsset = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, HASH_LENGTH);

export async function writeAsset(localPath, bytes) {
    await fs.mkdir(path.dirname(localPath), { recursive: true });

    const tempPath = `${localPath}.tmp`;

    await fs.writeFile(tempPath, bytes);
    await fs.rename(tempPath, localPath);
}

export function createAssetRefresher({ directory, fetchManifest, fetchAsset }) {
    const replaced = new Map();
    let refreshing = null;

    async function refreshFile(file, expectedHash) {
        const localPath = resolveInside(directory, file);

        if (!localPath) return false;

        let current;

        try {
            current = await fs.readFile(localPath);
        } catch {
            return false;
        }

        if (hashAsset(current) === expectedHash) return false;

        const bytes = await fetchAsset(file);

        if (!bytes || hashAsset(bytes) !== expectedHash) return false;

        await writeAsset(localPath, bytes);

        replaced.set(file, expectedHash);

        return true;
    }

    async function update() {
        let files;

        try {
            files = Object.entries((await fetchManifest()).files);
        } catch (err) {
            console.error('Assets manifest refresh failed:', err);
            return 0;
        }

        let count = 0;

        for (const [file, hash] of files) {
            try {
                if (await refreshFile(file, hash)) count++;
            } catch (err) {
                console.error(`Failed to refresh ${file}:`, err);
            }
        }

        return count;
    }

    function refresh() {
        refreshing ??= update().finally(() => {
            refreshing = null;
        });

        return refreshing;
    }

    return {
        refresh,
        replacedHash: (file) => replaced.get(file),
    };
}

import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAssetRefresher, hashAsset, writeAsset } from '../../src/main/assetRefresher.js';

const FILE = 'games/thumbs/zenless_zone_zero_3.1.webp';
const OLD = Buffer.from('old');
const NEW = Buffer.from('new');
let directory;
let remote;
let files;
let fetchAsset;
let fetchManifest;

const localPath = (file) => path.join(directory, file);
const create = () => createAssetRefresher({ directory, fetchManifest, fetchAsset });

beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'asset-refresher-'));
    remote = { [FILE]: NEW };
    files = { [FILE]: hashAsset(NEW) };
    fetchAsset = vi.fn(async (file) => remote[file] ?? null);
    fetchManifest = vi.fn(async () => ({ files }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
    vi.restoreAllMocks();
    await fs.rm(directory, { recursive: true, force: true });
});

describe('asset refresher', () => {
    it('replaces a cached file that changed', async () => {
        const refresher = create();

        await writeAsset(localPath(FILE), OLD);
        await refresher.refresh();

        expect(await fs.readFile(localPath(FILE))).toEqual(NEW);
        expect(refresher.replacedHash(FILE)).toBe(hashAsset(NEW));
        expect(await fs.readdir(path.dirname(localPath(FILE)))).toEqual([path.basename(FILE)]);
    });

    it('leaves current files alone', async () => {
        const refresher = create();

        await writeAsset(localPath(FILE), NEW);
        await refresher.refresh();

        expect(fetchAsset).not.toHaveBeenCalled();
        expect(refresher.replacedHash(FILE)).toBeUndefined();
    });

    it('does not download files that are not cached', async () => {
        await create().refresh();

        expect(fetchAsset).not.toHaveBeenCalled();
    });

    it('keeps the old file until the download matches the manifest', async () => {
        const refresher = create();

        await writeAsset(localPath(FILE), OLD);
        remote[FILE] = Buffer.from('outdated');
        await refresher.refresh();

        expect(await fs.readFile(localPath(FILE))).toEqual(OLD);

        remote[FILE] = NEW;
        await refresher.refresh();

        expect(await fs.readFile(localPath(FILE))).toEqual(NEW);
    });

    it('keeps the old file when the download is missing', async () => {
        await writeAsset(localPath(FILE), OLD);
        remote = {};
        await create().refresh();

        expect(await fs.readFile(localPath(FILE))).toEqual(OLD);
    });

    it('continues after a file fails', async () => {
        const broken = 'games/broken.webp';

        files = { [broken]: hashAsset(NEW), ...files };
        fetchAsset.mockRejectedValueOnce(new Error('offline'));
        await writeAsset(localPath(broken), OLD);
        await writeAsset(localPath(FILE), OLD);
        await create().refresh();

        expect(await fs.readFile(localPath(broken))).toEqual(OLD);
        expect(await fs.readFile(localPath(FILE))).toEqual(NEW);
    });

    it.each([
        ['offline', () => Promise.reject(new Error('offline'))],
        ['null', async () => null],
        ['without files', async () => ({})],
    ])('does nothing when the manifest is %s', async (_, manifest) => {
        fetchManifest.mockImplementation(manifest);
        await writeAsset(localPath(FILE), OLD);
        await create().refresh();

        expect(fetchAsset).not.toHaveBeenCalled();
        expect(await fs.readFile(localPath(FILE))).toEqual(OLD);
    });

    it('ignores paths outside the cache', async () => {
        const outside = path.join(directory, 'secret.webp');
        const assets = path.join(directory, 'assets');

        await fs.mkdir(assets);
        await fs.writeFile(outside, OLD);
        files = { '../secret.webp': hashAsset(NEW) };
        await createAssetRefresher({ directory: assets, fetchManifest, fetchAsset }).refresh();

        expect(fetchAsset).not.toHaveBeenCalled();
        expect(await fs.readFile(outside)).toEqual(OLD);
    });

    it('shares a refresh that is already running', async () => {
        const refresher = create();

        await Promise.all([refresher.refresh(), refresher.refresh()]);

        expect(fetchManifest).toHaveBeenCalledTimes(1);
    });
});

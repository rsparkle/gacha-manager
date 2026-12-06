import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { net } from 'electron';

const LOCAL_LOW = path.join(os.homedir(), 'AppData', 'LocalLow');
const GACHA_URL = /https:\/\/[^\0-\x20\x7f-\xff"'<>]+?\/api\/get(?:Ld)?GachaLog(?:V\d+)?\?[^\0-\x20\x7f-\xff"'<>]+/g;
const ALLOWED_DOMAINS = ['hoyoverse.com', 'mihoyo.com'];
const WEB_CACHES = 'webCaches';
const CACHE_FILE = ['Cache', 'Cache_Data', 'data_2'];

const PAGE_SIZE = 20;
const REQUEST_DELAY_MS = 500;
const RETRY_DELAYS_MS = [2000, 4000, 8000, 16000];
const REQUEST_TIMEOUT_MS = 15000;
const RETCODE_AUTHKEY_EXPIRED = -101;
const RETCODE_TOO_FREQUENT = -110;

const GAMES = {
    hk4e: {
        gachaTypeParam: 'gacha_type',
        uigfFields: (pull) => ({ uigf_gacha_type: pull.gacha_type === '400' ? '301' : pull.gacha_type }),
        cache: {
            logFolders: [
                ['miHoYo', 'Genshin Impact'],
                ['miHoYo', '原神'],
            ],
            logFiles: ['output_log.txt'],
            dataDir: /[A-Z]:[\\/][^\r\n:*?"<>|]*?(?:GenshinImpact|YuanShen)_Data/gi,
        },
    },
    hkrpg: {
        gachaTypeParam: 'gacha_type',
        uigfFields: (pull) => ({ gacha_id: pull.gacha_id ?? '' }),
        endpoints: { default: 'getGachaLog', 21: 'getLdGachaLog', 22: 'getLdGachaLog' },
        cache: {
            logFolders: [
                ['Cognosphere', 'Star Rail'],
                ['miHoYo', '崩坏：星穹铁道'],
            ],
            logFiles: ['Player.log', 'Player-prev.log'],
            dataDir: /[A-Z]:[\\/][^\r\n:*?"<>|]*?StarRail_Data/gi,
        },
    },
    nap: {
        gachaTypeParam: 'real_gacha_type',
        uigfFields: (pull, banner) => ({ gacha_type: banner.gachaType, gacha_id: pull.gacha_id ?? '' }),
        cache: {
            logFolders: [
                ['Cognosphere', 'Zenless Zone Zero'],
                ['miHoYo', '绝区零'],
                ['miHoYo', 'ZenlessZoneZero'],
            ],
            logFiles: ['Player.log', 'Player-prev.log'],
            dataDir: /[A-Z]:[\\/][^\r\n:*?"<>|]*?ZenlessZoneZero_Data/gi,
        },
    },
};

function gameOf(adapter) {
    const game = GAMES[adapter?.uigfKey];

    if (!game) throw new Error('unsupported_game');

    return game;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const statOrNull = (file) => fs.stat(file).catch(() => null);

const logPaths = ({ logFolders, logFiles }) =>
    logFolders.flatMap((folder) => logFiles.map((name) => path.join(LOCAL_LOW, ...folder, name)));

async function newestExisting(files) {
    const stats = await Promise.all(files.map(async (file) => ({ file, stat: await statOrNull(file) })));

    return stats
        .filter(({ stat }) => stat?.isFile())
        .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs)
        .map(({ file }) => file);
}

async function findDataDir(cache) {
    const logs = await newestExisting(logPaths(cache));

    if (logs.length === 0) throw new Error('log_not_found');

    for (const log of logs) {
        const matches = (await fs.readFile(log, 'utf-8')).match(cache.dataDir) ?? [];

        for (const match of matches.reverse()) {
            const dir = path.normalize(match);

            if ((await statOrNull(dir))?.isDirectory()) return dir;
        }
    }

    throw new Error('game_path_not_found');
}

async function findCacheFile(dataDir) {
    const root = path.join(dataDir, WEB_CACHES);
    const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => []);

    const candidates = entries
        .filter((entry) => entry.isDirectory() && entry.name !== CACHE_FILE[0])
        .map((entry) => path.join(root, entry.name, ...CACHE_FILE));

    candidates.push(path.join(root, ...CACHE_FILE));

    const [newest] = await newestExisting(candidates);

    if (!newest) throw new Error('cache_not_found');

    return newest;
}

async function readCopy(file) {
    const copy = path.join(os.tmpdir(), `gacha-manager-cache-${process.pid}-${Date.now()}`);

    try {
        await fs.copyFile(file, copy);

        return await fs.readFile(copy);
    } finally {
        await fs.rm(copy, { force: true });
    }
}

const isAllowedHost = (hostname) => ALLOWED_DOMAINS.some((domain) => hostname.endsWith(`.${domain}`));

function authkeyOf(url) {
    try {
        const { hostname, searchParams } = new URL(url);

        return isAllowedHost(hostname) ? searchParams.get('authkey') : null;
    } catch {
        return null;
    }
}

export function uniqueGachaLogUrls(text) {
    const byAuthkey = new Map();

    for (const url of (text.match(GACHA_URL) ?? []).reverse()) {
        const authkey = authkeyOf(url);

        if (authkey && !byAuthkey.has(authkey)) byAuthkey.set(authkey, url);
    }

    return [...byAuthkey.values()];
}

async function findGachaLogUrls(adapter) {
    if (process.platform !== 'win32') throw new Error('unsupported_platform');

    const cacheFile = await findCacheFile(await findDataDir(gameOf(adapter).cache));
    const urls = uniqueGachaLogUrls((await readCopy(cacheFile)).toString('latin1'));

    if (urls.length === 0) throw new Error('url_not_found');

    return urls;
}

function pageUrl(baseUrl, adapter, banner, endId, size = PAGE_SIZE) {
    const game = gameOf(adapter);
    const url = new URL(baseUrl);
    const endpoint = game.endpoints?.[banner.gachaType] ?? game.endpoints?.default;
    if (endpoint) url.pathname = url.pathname.replace(/[^/]+$/, endpoint);

    if (game.gachaTypeParam !== 'gacha_type') url.searchParams.delete('gacha_type');
    url.searchParams.delete('begin_id');
    url.searchParams.set(game.gachaTypeParam, banner.gachaType);
    url.searchParams.set('page', '1');
    url.searchParams.set('size', String(size));
    url.searchParams.set('end_id', endId);
    url.searchParams.set('lang', 'en-us');

    return url.toString();
}

let nextRequestAt = 0;

async function waitForTurn() {
    const wait = nextRequestAt - Date.now();

    if (wait > 0) await sleep(wait);

    nextRequestAt = Date.now() + REQUEST_DELAY_MS;
}

async function requestPage(url) {
    try {
        const response = await net.fetch(url, {
            cache: 'no-store',
            credentials: 'omit',
            redirect: 'error',
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (!response.ok) throw new Error(`http_${response.status}`);

        return await response.json();
    } catch (err) {
        if (err.name === 'TimeoutError') throw new Error('request_timeout', { cause: err });

        throw err;
    }
}

async function fetchPage(url) {
    for (let attempt = 0; ; attempt++) {
        await waitForTurn();

        const { retcode, message, data } = await requestPage(url);

        if (retcode === 0) return data;

        if (retcode === RETCODE_AUTHKEY_EXPIRED || (retcode === -1 && /auth\s*key/i.test(message ?? ''))) {
            throw new Error('authkey_expired');
        }

        if (retcode === RETCODE_TOO_FREQUENT && attempt < RETRY_DELAYS_MS.length) {
            await sleep(RETRY_DELAYS_MS[attempt]);
            continue;
        }

        throw new Error(`retcode_${retcode}`);
    }
}

export async function fetchGachaLog(baseUrl, adapter, onProgress, knownIds) {
    const pulls = [];
    let timeZone = null;

    for (const banner of adapter.banners) {
        let endId = '0';
        let count = 0;

        onProgress({ banner: banner.label, count });

        while (true) {
            const data = await fetchPage(pageUrl(baseUrl, adapter, banner, endId));
            const list = data?.list ?? [];
            const stopAt = list.findIndex((pull) => knownIds.has(String(pull.id)));
            const fresh = stopAt === -1 ? list : list.slice(0, stopAt);

            if (data?.region_time_zone) timeZone ??= data.region_time_zone;

            if (list.length === 0) break;

            pulls.push(...fresh.map((pull) => ({ ...pull, bannerId: banner.id })));
            count += fresh.length;
            endId = list.at(-1).id;

            onProgress({ banner: banner.label, count });

            const pageSize = Number(data?.size) || PAGE_SIZE;
            if (fresh.length < list.length || list.length < pageSize) break;
        }
    }

    return { pulls, timeZone };
}

async function ownerOf(baseUrl, adapter) {
    for (const banner of adapter.banners) {
        const pull = (await fetchPage(pageUrl(baseUrl, adapter, banner, '0', 1)))?.list?.[0];

        if (pull) return String(pull.uid);
    }

    return null;
}

export async function pickGachaLogUrl(urls, adapter, uid) {
    let fallback = null;

    for (const url of urls) {
        let owner;

        try {
            owner = await ownerOf(url, adapter);
        } catch (err) {
            if (err.message === 'authkey_expired') continue;

            throw err;
        }

        if (!uid || owner === String(uid)) return { url, owner };

        fallback ??= { url, owner };
    }

    if (!fallback) throw new Error('authkey_expired');

    return fallback;
}

function toRecord(adapter, pull, banner) {
    return {
        id: pull.id,
        item_id: pull.item_id ?? '',
        name: pull.name,
        item_type: pull.item_type,
        rank_type: pull.rank_type,
        count: pull.count ?? '1',
        time: pull.time,
        gacha_type: pull.gacha_type,
        ...gameOf(adapter).uigfFields?.(pull, banner),
    };
}

export function toUigfEntry(adapter, { pulls, timeZone }, { uid, knownIds }) {
    if (pulls.length === 0 && knownIds.size === 0) throw new Error('no_pulls_found');

    const banners = new Map(adapter.banners.map((banner) => [banner.id, banner]));

    return {
        uid: pulls.length > 0 ? String(pulls[0].uid) : uid,
        timezone: timeZone,
        lang: 'en-us',
        list: pulls.map((pull) => toRecord(adapter, pull, banners.get(pull.bannerId))),
    };
}

async function findLink(adapter, uid) {
    return pickGachaLogUrl(await findGachaLogUrls(adapter), adapter, uid);
}

async function fetchPulls(adapter, { url, uid = null, knownIds = new Set() }, onProgress = () => {}) {
    return toUigfEntry(adapter, await fetchGachaLog(url, adapter, onProgress, knownIds), { uid, knownIds });
}

export default { findLink, fetchPulls };

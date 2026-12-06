import {
    USER_DATA_VERSION,
    UserDataMigrationError,
    NewerUserDataVersionError,
    emptyUserData,
    parseUserData,
    serializeUserData,
} from '../../../shared/accounts/accountsFile.js';
import { migrateSettings } from '../../../shared/settings.js';

const PREFIX = 'gacha-manager:';

export const KEYS = {
    accounts: `${PREFIX}accounts`,
    settings: `${PREFIX}settings`,
    gameConfig: `${PREFIX}game-config`,
    gameTasks: `${PREFIX}game-tasks`,
    independentEvents: `${PREFIX}independent-events`,
    usagePing: `${PREFIX}usage-ping`,
    items: (abbr) => `${PREFIX}items-${abbr}`,
};

export function read(key) {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

const storageError = (err) =>
    new Error(
        err?.name === 'QuotaExceededError'
            ? 'Browser storage is full, so the change could not be saved'
            : 'This browser is blocking site storage, so the change could not be saved',
        { cause: err },
    );

export function write(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch (err) {
        throw storageError(err);
    }
}

export function readJson(key) {
    const text = read(key);

    return text === null ? null : JSON.parse(text);
}

export function writeJson(key, value) {
    write(key, JSON.stringify(value));
}

export function createSettingsStore() {
    let data = {};

    function reload() {
        try {
            const stored = readJson(KEYS.settings);
            const valid = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
            const migrated = migrateSettings(valid);

            if (migrated !== valid) writeJson(KEYS.settings, migrated);

            data = migrated;
        } catch {
            data = {};
        }
    }

    reload();

    return {
        reload,
        get store() {
            return structuredClone(data);
        },
        get(key, fallback) {
            return data[key] === undefined ? fallback : data[key];
        },
        set(keyOrValues, value) {
            const changes = typeof keyOrValues === 'string' ? { [keyOrValues]: value } : keyOrValues;
            const next = { ...data, ...structuredClone(changes) };

            writeJson(KEYS.settings, next);
            data = next;
        },
    };
}

const DB_NAME = 'gacha-manager';
const PULLS_STORE = 'pulls';

const settle = (request) =>
    new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });

const commit = (transaction) =>
    new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });

function openDatabase() {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => request.result.createObjectStore(PULLS_STORE);

    return settle(request);
}

export function createPullsStorage() {
    const files = new Map();
    let db = null;
    let loading = null;
    let lastWrite = Promise.resolve();
    let persistRequested = false;

    async function loadAll() {
        try {
            db = await openDatabase();

            const store = db.transaction(PULLS_STORE).objectStore(PULLS_STORE);
            const [keys, values] = await Promise.all([settle(store.getAllKeys()), settle(store.getAll())]);

            keys.forEach((key, index) => files.set(key, values[index]));
        } catch (err) {
            loading = null;
            throw new Error('This browser is blocking site storage, so pulls could not be loaded', { cause: err });
        }
    }

    function requestPersistence() {
        if (persistRequested) return;

        persistRequested = true;
        navigator.storage?.persist?.().catch(() => {});
    }

    return {
        load: () => (loading ??= loadAll()),
        read: (name) => files.get(name) ?? null,
        write(name, data) {
            const transaction = db.transaction(PULLS_STORE, 'readwrite');

            transaction.objectStore(PULLS_STORE).put(data, name);
            files.set(name, data);
            lastWrite = commit(transaction).catch((err) => {
                throw storageError(err);
            });
            lastWrite.catch(() => {});
            requestPersistence();
        },
        flush: () => lastWrite,
    };
}

const NEWER_DATA_PROMPT =
    'Your accounts were saved by a newer version of Gacha Manager.\n\n' +
    'Reload the page to get the latest version, or press OK to start fresh. ' +
    'Starting fresh keeps your current data as a backup, so you can import it after updating.';

function startFresh(text, reason) {
    write(`${KEYS.accounts}.${reason}-${Date.now()}`, text);
    write(KEYS.accounts, serializeUserData(emptyUserData()));

    return emptyUserData();
}

export function createAccountsStorage() {
    return {
        load() {
            const text = read(KEYS.accounts);

            if (text === null) return emptyUserData();

            let result;

            try {
                result = parseUserData(text);
            } catch (err) {
                if (err instanceof NewerUserDataVersionError) {
                    if (globalThis.confirm?.(NEWER_DATA_PROMPT)) return startFresh(text, 'newer');
                    throw err;
                }

                if (err instanceof UserDataMigrationError) throw err;

                console.error('Saved accounts could not be read, starting fresh:', err);

                return startFresh(text, 'corrupt');
            }

            if (result.fromVersion !== USER_DATA_VERSION) {
                write(`${KEYS.accounts}.v${result.fromVersion}-backup`, text);
                write(KEYS.accounts, serializeUserData(result));
            }

            return { accounts: result.accounts, custom: result.custom };
        },

        save(data) {
            write(KEYS.accounts, serializeUserData(data));
        },
    };
}

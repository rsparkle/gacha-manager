import { createAccountService } from '../../../shared/accounts/accountService.js';
import { backupFileName } from '../../../shared/accounts/accountsFile.js';
import { createDeadlineNotifier } from '../../../shared/deadlineNotifier.js';
import { createGameDataLoader } from '../../../shared/gameDataLoader.js';
import { FOCUS_REFRESH_MS, GAME_DATA_REFRESH_MS, USAGE_URL, WEB_ORIGIN } from '../../../shared/remote.js';
import { createUsagePing } from '../../../shared/usagePing.js';
import { downloadBlob, downloadTextFile, pickTextFile } from './files.js';
import { detectHardwareAcceleration } from './graphics.js';
import { createImageResolver } from './images.js';
import { ensurePermission, showNotification } from './notifications.js';
import {
    PUSH_HINTS,
    createPushSync,
    disablePush,
    enablePush,
    isPushEnabled,
    pushStatus,
    registerServiceWorker,
} from './push.js';
import { createPullService } from '../../../shared/pulls/pullService.js';
import { createItemsLoader } from '../../../shared/pulls/items.js';
import { computeReminders } from '../../../shared/pushReminders.js';
import { DEFAULT_SETTINGS, normalizePushNotifications } from '../../../shared/settings.js';
import {
    KEYS,
    createAccountsStorage,
    createPullsStorage,
    createSettingsStore,
    read,
    readJson,
    write,
    writeJson,
} from './storage.js';

const settings = createSettingsStore();
const pushSync = createPushSync((now) =>
    computeReminders({
        computeGroups: (time) => accounts.computeGroups(time),
        enabledAccountIds: (key, gameName) => accounts.getAccountIds(key, gameName),
        ...normalizePushNotifications(settings.get('pushNotifications')),
        monthlySubCheck: settings.get('monthlySubCheck', DEFAULT_SETTINGS.monthlySubCheck),
        now,
    }),
);
const gameDataListeners = new Set();
const externalChangeListeners = new Set();

let accounts = null;
let started = null;

const subscribe = (listeners) => (callback) => {
    listeners.add(callback);

    return () => listeners.delete(callback);
};

const emit = (listeners, ...args) => {
    for (const listener of listeners) listener(...args);
};

const gameData = createGameDataLoader({
    readCache: () => {
        const config = readJson(KEYS.gameConfig);
        const tasks = readJson(KEYS.gameTasks);

        if (!config || !tasks) throw new Error('No cached game data');

        return { config, tasks, independentEvents: readJson(KEYS.independentEvents) ?? [] };
    },
    writeCache: ({ config, tasks, independentEvents }) => {
        writeJson(KEYS.gameConfig, config);
        writeJson(KEYS.gameTasks, tasks);
        writeJson(KEYS.independentEvents, independentEvents ?? []);
    },
    onUpdate: (data) => {
        accounts.setGameData(data);
        emit(gameDataListeners);
    },
});

const pullsStorage = createPullsStorage();

const pullsReady = () => Promise.all([ready(), pullsStorage.load()]);

const pulls = createPullService({
    storage: pullsStorage,
    appVersion: __APP_VERSION__,
    getAbbr: (gameName) => gameData.current?.config?.[gameName]?.abbr,
});

const items = createItemsLoader({
    readCache: (abbr) => readJson(KEYS.items(abbr)),
    writeCache: (abbr, data) => writeJson(KEYS.items(abbr), data),
});

function reloadFromOtherTab(event) {
    if (![null, KEYS.accounts, KEYS.settings].includes(event.key)) return;

    settings.reload();

    try {
        accounts.reload();
    } catch (err) {
        console.error('Failed to reload accounts changed in another tab:', err);
        return;
    }

    emit(externalChangeListeners, 'otherTab');
}

async function start() {
    registerServiceWorker();

    const initial = await gameData.load();

    accounts = createAccountService({ storage: createAccountsStorage(), settings });

    const notifier = createDeadlineNotifier({
        computeGroups: (now) => accounts.computeGroups(now),
        enabledAccountIds: (key, gameName) => accounts.getAccountIds(key, gameName),
        notify: (payload) => {
            if (!isPushEnabled()) showNotification(payload);
        },
    });

    accounts.onChange(notifier.refresh);
    accounts.onChange(pushSync.schedule);
    accounts.setGameData(gameData.current);
    accounts.syncCalendarMonthlySubs();

    const usage = createWebUsagePing();

    usage.check();

    window.addEventListener('storage', reloadFromOtherTab);

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;

        notifier.refresh();
        pushSync.schedule();
        gameData.refreshIfStale(FOCUS_REFRESH_MS);
        usage.check();
    });

    setInterval(() => {
        gameData.refresh();
        pushSync.schedule();
    }, GAME_DATA_REFRESH_MS);

    if (initial.fromCache) gameData.refresh();

    return accounts;
}

function createWebUsagePing() {
    if (!USAGE_URL || window.location.origin !== WEB_ORIGIN) return { check: () => {} };

    return createUsagePing({
        version: __APP_VERSION__,
        platform: () => (window.matchMedia?.('(pointer: coarse)').matches ? 'mobile' : 'web'),
        read: () => read(KEYS.usagePing),
        write: (date) => {
            try {
                write(KEYS.usagePing, date);
            } catch (err) {
                console.error('Failed to save usage ping date:', err);
            }
        },
    });
}

const ready = () => (started ??= start());

const withAccounts =
    (action) =>
    async (...args) =>
        structuredClone(action(await ready(), ...args));

export default {
    name: 'web',

    gameData: {
        load: async () => {
            await ready();

            return structuredClone(gameData.current);
        },
        onUpdated: subscribe(gameDataListeners),
    },

    images: {
        getUrl: createImageResolver(),
        onUpdated: () => () => {},
    },

    accounts: {
        getGroups: withAccounts((service) => service.computeGroups()),
        insert: withAccounts((service, gameList) => service.insertAccounts(gameList)),
        update: withAccounts((service, gameName, id, changes) => service.updateAccount(gameName, id, changes)),
        remove: withAccounts((service, gameName, id) => service.deleteAccount(gameName, id)),
        setTaskCompleted: withAccounts((service, gameName, accountId, taskId, completed) =>
            service.setTaskCompleted(gameName, taskId, accountId, completed),
        ),
        syncCalendarMonthlySubs: withAccounts((service) => service.syncCalendarMonthlySubs()),
        createCustomGame: withAccounts((service) => service.createCustomGame()),
        renameCustomGame: withAccounts((service, gameKey, name) => service.renameCustomGame(gameKey, name)),
        deleteCustomGame: withAccounts((service, gameKey) => service.deleteCustomGame(gameKey)),
        addCustomTask: withAccounts((service, gameKey, task) => service.addCustomTask(gameKey, task)),
        updateCustomTask: withAccounts((service, gameKey, taskId, task) =>
            service.updateCustomTask(gameKey, taskId, task),
        ),
        deleteCustomTask: withAccounts((service, gameKey, taskId) => service.deleteCustomTask(gameKey, taskId)),
        exportToFile: async () => {
            downloadTextFile(backupFileName(), (await ready()).exportAccounts());

            return true;
        },
        importFromFile: async () => {
            const text = await pickTextFile('application/json,.json');

            if (text === null) return false;

            (await ready()).importAccounts(text);

            return true;
        },
        onExternalChange: subscribe(externalChangeListeners),
    },

    items: {
        get: async (gameName) => {
            await ready();

            return structuredClone(await items.get(gameData.current?.config?.[gameName]?.abbr));
        },
    },

    pulls: {
        get: async (query) => {
            await pullsReady();

            return structuredClone(pulls.getPulls(query));
        },
        findOwner: (query) => pulls.findPullsOwner(query),
        fetch: async (query) => {
            await pullsReady();

            return pulls.fetchPulls(query);
        },
        save: async (payload) => {
            await pullsReady();

            const result = pulls.savePulls(payload);

            await pullsStorage.flush();

            return result;
        },
        exportToFile: async (query) => {
            await pullsReady();

            const file = pulls.exportPulls(query);

            if (!file) return false;

            downloadTextFile(file.fileName, file.text);

            return true;
        },
        saveImage: async ({ fileName, bytes }) => {
            downloadBlob(fileName, new Blob([bytes], { type: 'image/png' }));

            return true;
        },
        saveVideo: async ({ fileName, bytes }) => {
            downloadBlob(fileName, new Blob([bytes], { type: fileName.endsWith('.mp4') ? 'video/mp4' : 'video/webm' }));

            return true;
        },
        onImportProgress: () => () => {},
    },

    settings: {
        load: async () => settings.store,
        save: async (next) => {
            const notificationsAllowed = await ensurePermission(next);
            const result = (await ready()).saveSettings(next);

            return { ...result, restartRequired: false, notificationsBlocked: !notificationsAllowed };
        },
    },

    graphics: {
        hardwareAcceleration: async () => detectHardwareAcceleration(),
    },

    push: {
        hints: PUSH_HINTS,
        status: async () => pushStatus(),
        enable: async () => {
            await enablePush();
            await ready();
            await pushSync.now();
        },
        disable: disablePush,
    },

    desktop: null,
};

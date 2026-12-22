import {
    app,
    BrowserWindow,
    clipboard,
    ipcMain,
    protocol,
    net,
    Notification,
    dialog,
    Tray,
    Menu,
    powerMonitor,
    screen,
    shell,
} from 'electron';

import { createAccountService } from '../shared/accounts/accountService.js';
import { backupFileName } from '../shared/accounts/accountsFile.js';
import { createAssetDownloader } from '../shared/assetDownloader.js';
import { createDeadlineNotifier } from '../shared/deadlineNotifier.js';
import { createGameDataLoader } from '../shared/gameDataLoader.js';
import { DEFAULT_SETTINGS, migrateSettings } from '../shared/settings.js';
import { createUsagePing } from '../shared/usagePing.js';
import {
    FOCUS_REFRESH_MS,
    GAME_DATA_REFRESH_MS,
    RELEASES_URL,
    STATUS_URL,
    USAGE_URL,
    assetUrl,
    createConditionalFetch,
    encodePath,
    fetchJson,
} from '../shared/remote.js';
import { createAccountsFileStorage } from './accountsStorage.js';
import { isOlderVersion } from './appVersion.js';
import { createAssetRefresher, writeAsset } from './assetRefresher.js';
import { STARTUP_ARG, parseLaunchOptions } from './launchOptions.js';
import { resolveInside } from './safePath.js';
import { PULL_SOURCES } from './pullSources/index.js';
import { createClipboardSource } from './pullSources/clipboard.js';
import { createPullsFileStorage } from './pullsStorage.js';
import { createPullService } from '../shared/pulls/pullService.js';
import { createItemsLoader } from '../shared/pulls/items.js';
import { ASSETS_MANIFEST_PATH, itemsPath } from '../shared/gameData.js';

import path from 'node:path';
import { promises as fs, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { execFile } from 'node:child_process';
import Store from 'electron-store';
import log from 'electron-log/main';

const LAUNCH_OPTIONS = parseLaunchOptions(process.argv);

if (LAUNCH_OPTIONS.clean) {
    const cleanUserData = path.join(app.getPath('temp'), 'gacha-manager-clean');

    try {
        rmSync(cleanUserData, { recursive: true, force: true });
    } catch (err) {
        console.error('Could not reset the clean profile:', err.message);
    }

    app.setPath('userData', cleanUserData);
}

Object.assign(console, log.functions);
log.errorHandler.startCatching();

if (LAUNCH_OPTIONS.clean) console.log(`Clean start using ${app.getPath('userData')}`);
if (LAUNCH_OPTIONS.localDataDir) console.log(`Using local game data from ${LAUNCH_OPTIONS.localDataDir}`);

const { autoUpdater } = require('electron-updater');

const store = new Store();
const usageStore = new Store({ name: 'usage' });

const PRELOAD_PATH = path.join(__dirname, 'preload.js');

const ASSETS_CACHE = path.join(app.getPath('userData'), 'assets');

const IMAGES_DIR = LAUNCH_OPTIONS.localDataDir ?? ASSETS_CACHE;

const CONFIG_CACHE = path.join(app.getPath('userData'), 'game-config.json');

const TASKS_CACHE = path.join(app.getPath('userData'), 'game-tasks.json');

const INDEPENDENT_EVENTS_CACHE = path.join(app.getPath('userData'), 'independent-events.json');

const ACCOUNTS_FILE = path.join(app.getPath('userData'), 'accounts.json');

const PULLS_DIR = path.join(app.getPath('userData'), 'pulls');

const ITEMS_CACHE = path.join(app.getPath('userData'), 'game-items');

const RENDERER_ROOT = path.join(__dirname, '../renderer/main_window');

const CACHE_TOUCH_AFTER_MS = 24 * 60 * 60 * 1000;
const UPDATE_CHECK_MS = 6 * 60 * 60 * 1000;
const USAGE_CHECK_MS = 60 * 60 * 1000;
const SNOOZE_OPTIONS = [
    [15, '15 minutes'],
    [30, '30 minutes'],
    [60, '1 hour'],
    [120, '2 hours'],
    [240, '4 hours'],
];

const migratedSettings = migrateSettings(store.store);
if (migratedSettings !== store.store) store.store = migratedSettings;

let accounts = null;
let notifier = null;
let updatesStarted = false;
let updateState = { status: 'idle', version: null, notes: '', percent: 0, failed: false };
let updateDismissed = false;
let updateNotification = null;
let deadlineNotification = null;
let mainWindow;
let monitorInterval = null;
let checkingProcesses = false;
let tray = null;
let hidingToTray = false;
let appUpdateRequired = false;
let appStarted = false;

const download = createAssetDownloader();
const pendingDownloads = new Map();
const HARDWARE_ACCELERATION = store.get('hardwareAcceleration', DEFAULT_SETTINGS.hardwareAcceleration);

if (!HARDWARE_ACCELERATION) app.disableHardwareAcceleration();

app.setAppUserModelId('com.electron.gacha-manager');

protocol.registerSchemesAsPrivileged([
    {
        scheme: 'app',
        privileges: {
            secure: true,
            standard: true,
        },
    },
    {
        scheme: 'asset',
        privileges: {
            secure: true,
            standard: true,
            corsEnabled: true,
        },
    },
]);

function sendToWindow(channel, payload) {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(channel, payload);
    }
}

async function checkAppStatus() {
    try {
        const status = await fetchJson(STATUS_URL);

        appUpdateRequired =
            typeof status.min_app_version === 'string' && isOlderVersion(app.getVersion(), status.min_app_version);
        setUpdateState({});
    } catch (err) {
        console.error('Status check failed:', err);
    }
}

async function readJson(file) {
    return JSON.parse(await fs.readFile(file, 'utf-8'));
}

async function writeJson(file, data) {
    await fs.mkdir(path.dirname(file), { recursive: true });

    const tempFile = `${file}.tmp`;

    await fs.writeFile(tempFile, JSON.stringify(data, null, 2));
    await fs.rename(tempFile, file);
}

const fetchGameDataFile = createConditionalFetch();

const gameData = createGameDataLoader({
    readSource: (relativePath) => fetchGameDataFile(assetUrl(relativePath)),
    readCache: async () => {
        const [config, tasks, independentEvents] = await Promise.all([
            readJson(CONFIG_CACHE),
            readJson(TASKS_CACHE),
            readJson(INDEPENDENT_EVENTS_CACHE).catch(() => []),
        ]);

        return { config, tasks, independentEvents };
    },
    writeCache: ({ config, tasks, independentEvents }) =>
        Promise.all([
            writeJson(CONFIG_CACHE, config),
            writeJson(TASKS_CACHE, tasks),
            writeJson(INDEPENDENT_EVENTS_CACHE, independentEvents ?? []),
        ]),
    onUpdate: (data) => {
        accounts.setGameData(data);
        sendToWindow('game-data-updated');
    },
    onRejected: () => {
        new Notification({
            title: 'Game data update skipped',
            body: 'The latest game data was invalid, so the last working version is being used.',
        }).show();
    },
    ...(LAUNCH_OPTIONS.localDataDir && {
        readCache: () => Promise.reject(new Error('Skipped, using local game data')),
        writeCache: async () => {},
        readSource: (relativePath) => readJson(path.join(LAUNCH_OPTIONS.localDataDir, relativePath)),
    }),
});

function handleGameDetected(gameName) {
    try {
        if (accounts.completeAutomaticDailies(gameName)) sendToWindow('dailies-completed');
    } catch (err) {
        console.error('Automatic daily failed:', err);
    }
}

function getRunningProcesses() {
    return new Promise((resolve, reject) => {
        execFile(
            'tasklist',
            ['/FO', 'CSV', '/NH'],
            { windowsHide: true, maxBuffer: 10 * 1024 * 1024 },
            (error, stdout) => {
                if (error) {
                    reject(error);
                    return;
                }

                const names = new Set();

                for (const line of stdout.split(/\r?\n/)) {
                    const match = line.match(/^"([^"]+)"/);

                    if (match) names.add(match[1].toLowerCase());
                }

                resolve(names);
            },
        );
    });
}

async function checkProcesses() {
    if (checkingProcesses) return;

    const gamesToCheck = Object.entries(gameData.current.config).filter(
        ([gameName]) => accounts.getAccountIds('automaticDailies', gameName).length > 0,
    );

    if (gamesToCheck.length === 0) return;

    checkingProcesses = true;

    try {
        const running = await getRunningProcesses();

        for (const [gameName, gameConfig] of gamesToCheck) {
            if (typeof gameConfig.process === 'string' && running.has(gameConfig.process.toLowerCase())) {
                handleGameDetected(gameName);
            }
        }
    } catch (err) {
        console.error('Process check failed:', err);
    } finally {
        checkingProcesses = false;
    }
}

function startMonitoring() {
    if (monitorInterval) return;

    checkProcesses();

    monitorInterval = setInterval(checkProcesses, 30000);
}

function stopMonitoring() {
    clearInterval(monitorInterval);
    monitorInterval = null;
}

function syncMonitoring() {
    if (store.get('checkGachaProcesses', DEFAULT_SETTINGS.checkGachaProcesses)) {
        startMonitoring();
    } else {
        stopMonitoring();
    }
}

function isLaunchAtStartup() {
    if (!app.isPackaged) return store.get('launchAtStartup', false);

    const settings = app.getLoginItemSettings({ args: [STARTUP_ARG] });

    return settings.executableWillLaunchAtLogin ?? settings.openAtLogin;
}

function setLaunchAtStartup(enabled) {
    if (!app.isPackaged || typeof enabled !== 'boolean' || enabled === isLaunchAtStartup()) return;

    app.setLoginItemSettings({ openAtLogin: enabled, args: [STARTUP_ARG] });
}

async function deleteCacheFiles(months = 4) {
    const cutoffDate = new Date();

    cutoffDate.setMonth(cutoffDate.getMonth() - months);

    async function cleanDirectory(directory) {
        let entries;

        try {
            entries = await fs.readdir(directory, {
                withFileTypes: true,
            });
        } catch {
            return;
        }

        for (const entry of entries) {
            const filePath = path.join(directory, entry.name);

            try {
                if (entry.isDirectory()) {
                    await cleanDirectory(filePath);
                    continue;
                }

                const name = entry.name.toLowerCase();

                if (!name.endsWith('.webp') && !name.endsWith('.tmp')) {
                    continue;
                }

                const stats = await fs.stat(filePath);

                if (stats.mtime < cutoffDate) {
                    await fs.unlink(filePath);
                }
            } catch {
                // Skip files deleted or made inaccessible
            }
        }
    }

    await cleanDirectory(ASSETS_CACHE);
}

const readBytes = async (response) => Buffer.from(await response.arrayBuffer());

const assetRefresher = createAssetRefresher({
    directory: ASSETS_CACHE,
    fetchManifest: () => fetchJson(assetUrl(ASSETS_MANIFEST_PATH)),
    fetchAsset: (filename) => download(filename, readBytes),
});

function refreshAssets() {
    if (LAUNCH_OPTIONS.localDataDir) return;

    assetRefresher.refresh().then((replaced) => {
        if (replaced) sendToWindow('assets-updated');
    });
}

async function getImageUrl(filename) {
    if (typeof filename !== 'string') {
        throw new Error('Invalid filename');
    }

    const localPath = resolveInside(IMAGES_DIR, filename);

    if (!localPath) {
        throw new Error('Invalid filename');
    }

    try {
        const stats = await fs.stat(localPath);

        if (!LAUNCH_OPTIONS.localDataDir && Date.now() - stats.mtimeMs > CACHE_TOUCH_AFTER_MS) {
            const now = new Date();

            fs.utimes(localPath, now, now).catch(() => {});
        }
    } catch {
        if (LAUNCH_OPTIONS.localDataDir) return null;

        if (!pendingDownloads.has(filename)) {
            const pending = download(filename, async (response) =>
                writeAsset(localPath, await readBytes(response)),
            ).finally(() => pendingDownloads.delete(filename));

            pendingDownloads.set(filename, pending);
        }

        await pendingDownloads.get(filename);

        try {
            await fs.access(localPath);
        } catch {
            return null;
        }
    }

    const relativePath = path.relative(IMAGES_DIR, localPath).split(path.sep).join('/');

    const version = assetRefresher.replacedHash(relativePath);

    return `asset://cache/${encodePath(relativePath)}${version ? `?v=${version}` : ''}`;
}

function registerProtocols() {
    protocol.handle('app', (request) => {
        let relativePath;

        try {
            relativePath = decodeURIComponent(new URL(request.url).pathname);
        } catch {
            return new Response(null, { status: 400 });
        }

        const filePath = resolveInside(RENDERER_ROOT, relativePath);

        if (!filePath) {
            return new Response(null, { status: 403 });
        }

        return net.fetch(pathToFileURL(filePath).toString());
    });

    protocol.handle('asset', (request) => {
        let relativePath;

        try {
            relativePath = decodeURIComponent(new URL(request.url).pathname);
        } catch {
            return new Response(null, { status: 400 });
        }

        const filePath = resolveInside(IMAGES_DIR, relativePath);

        if (!filePath) {
            return new Response(null, { status: 403 });
        }

        return net
            .fetch(pathToFileURL(filePath).toString())
            .then((response) => {
                const headers = new Headers(response.headers);

                headers.set('Access-Control-Allow-Origin', '*');

                return new Response(response.body, { status: response.status, headers });
            })
            .catch(() => new Response(null, { status: 404 }));
    });
}

async function saveWithDialog({ defaultPath, filters, contents }) {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, { defaultPath, filters });

    if (canceled || !filePath) return false;

    await fs.writeFile(filePath, contents);

    return true;
}

function exportAccountsToFile() {
    return saveWithDialog({
        defaultPath: path.join(app.getPath('documents'), backupFileName()),
        filters: [{ name: 'Accounts backup', extensions: ['json'] }],
        contents: accounts.exportAccounts(),
    });
}

async function importAccountsFromFile() {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        filters: [{ name: 'Accounts backup', extensions: ['json'] }],
    });

    if (canceled || filePaths.length === 0) return false;

    accounts.importAccounts(await fs.readFile(filePaths[0], 'utf-8'));

    return true;
}

function isAutomaticUpdates() {
    return store.get('automaticUpdates', DEFAULT_SETTINGS.automaticUpdates);
}

function getUpdateState() {
    return {
        ...updateState,
        auto: isAutomaticUpdates(),
        dismissed: updateDismissed,
        required: appUpdateRequired,
    };
}

function setUpdateState(changes) {
    updateState = { ...updateState, ...changes };

    sendToWindow('update-state', getUpdateState());
}

function summarizeReleaseNotes(notes) {
    return typeof notes === 'string' ? notes.trim() : '';
}

function checkForUpdates() {
    if (updateState.status === 'downloading' || updateState.status === 'ready') return;

    autoUpdater.checkForUpdates().catch((err) => {
        console.error('Update check failed:', err);
    });
}

function downloadUpdate() {
    if (updateState.status !== 'available') return;

    setUpdateState({ status: 'downloading', percent: 0, failed: false });

    autoUpdater.downloadUpdate().catch((err) => {
        console.error('Update download failed:', err);
        setUpdateState({ status: 'available', failed: true });
    });
}

function showUpdateReadyNotification(version) {
    updateNotification = new Notification({
        title: 'Update ready',
        body: `Gacha Manager ${version} will be installed the next time you close the app.`,
    });

    updateNotification.on('click', showWindow);
    updateNotification.show();
}

function setupAutoUpdates() {
    autoUpdater.autoDownload = isAutomaticUpdates();

    if (updatesStarted) {
        if (autoUpdater.autoDownload) downloadUpdate();
        setUpdateState({});
        return;
    }

    if (!app.isPackaged) return;

    updatesStarted = true;

    autoUpdater.on('update-available', (info) => {
        if (info.version !== updateState.version) updateDismissed = false;

        setUpdateState({
            status: autoUpdater.autoDownload ? 'downloading' : 'available',
            version: info.version,
            notes: summarizeReleaseNotes(info.releaseNotes),
            percent: 0,
            failed: false,
        });
    });

    autoUpdater.on('download-progress', ({ percent }) => {
        setUpdateState({ status: 'downloading', percent: Math.floor(percent) });
    });

    autoUpdater.on('update-downloaded', (info) => {
        updateDismissed = false;
        setUpdateState({ status: 'ready', version: info.version, percent: 100 });

        if (!mainWindow) showUpdateReadyNotification(info.version);
    });

    autoUpdater.on('error', (err) => {
        console.error('Auto update failed:', err);

        if (updateState.status === 'downloading') {
            setUpdateState({ status: 'available', failed: true });
        }
    });

    checkForUpdates();
    setInterval(checkForUpdates, UPDATE_CHECK_MS);
}

const escapeXml = (text) =>
    text.replace(
        /[<>&'"]/g,
        (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[char],
    );

function deadlineToastXml({ title, body, deadline }) {
    const minutesLeft = (deadline - Date.now()) / 60_000;
    const options = SNOOZE_OPTIONS.filter(([minutes]) => minutes < minutesLeft);

    const actions = options.length
        ? `<actions>
            <input id="snoozeTime" type="selection" title="Remind me in" defaultInput="${options.at(-1)[0] >= 60 ? 60 : options.at(-1)[0]}">
                ${options.map(([minutes, label]) => `<selection id="${minutes}" content="${label}"/>`).join('')}
            </input>
            <action activationType="system" arguments="snooze" hint-inputId="snoozeTime" content=""/>
            <action activationType="system" arguments="dismiss" content=""/>
        </actions>`
        : '';

    return `<toast launch="open">
        <visual><binding template="ToastGeneric">
            <text>${escapeXml(title)}</text>
            ${body
                .split('\n')
                .map((line) => `<text>${escapeXml(line)}</text>`)
                .join('')}
        </binding></visual>
        ${actions}
    </toast>`;
}

function showDeadlineNotification(payload) {
    deadlineNotification = new Notification({ toastXml: deadlineToastXml(payload) });
    deadlineNotification.on('click', showWindow);
    deadlineNotification.show();
}

function startUsagePing() {
    if (!app.isPackaged || !USAGE_URL) return;

    const usage = createUsagePing({
        version: app.getVersion(),
        platform: () => 'desktop',
        read: () => usageStore.get('lastPing', null),
        write: (date) => usageStore.set('lastPing', date),
    });

    usage.check();
    setInterval(usage.check, USAGE_CHECK_MS);
    powerMonitor.on('resume', usage.check);
}

// --- Window Management ---

const ICON_PATH = app.isPackaged
    ? path.join(process.resourcesPath, 'icon.ico')
    : path.join(__dirname, '../../build/icon.ico');

let titleBarColors = { color: '#09090a', symbolColor: '#b0b0b8' };

const applyTitleBarColors = () => {
    if (process.platform === 'darwin' || !mainWindow || mainWindow.isDestroyed()) return;

    mainWindow.setTitleBarOverlay(titleBarColors);
};

const createMainWindow = ({ minimized = false } = {}) => {
    hidingToTray = false;

    mainWindow = new BrowserWindow({
        width: 1200,
        height: 750,
        minWidth: 800,
        minHeight: 550,
        show: false,
        icon: ICON_PATH,
        autoHideMenuBar: true,

        ...(process.platform !== 'darwin' && {
            titleBarStyle: 'hidden',
            titleBarOverlay: { ...titleBarColors, height: 32 },
        }),

        webPreferences: {
            preload: PRELOAD_PATH,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });

    const appOrigin =
        typeof MAIN_WINDOW_VITE_DEV_SERVER_URL !== 'undefined'
            ? new URL(MAIN_WINDOW_VITE_DEV_SERVER_URL).origin
            : 'app://.';

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith('https://')) shell.openExternal(url);

        return { action: 'deny' };
    });

    mainWindow.webContents.on('will-navigate', (event, url) => {
        if (!url.startsWith(appOrigin)) event.preventDefault();
    });

    if (typeof MAIN_WINDOW_VITE_DEV_SERVER_URL !== 'undefined') {
        mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
    } else {
        mainWindow.loadURL('app://./index.html');
    }

    mainWindow.once('ready-to-show', () => {
        if (minimized) {
            mainWindow.once('restore', () => mainWindow.maximize());
            mainWindow.minimize();
            return;
        }

        mainWindow.maximize();
        mainWindow.show();
    });

    for (const event of ['show', 'maximize', 'unmaximize', 'restore']) {
        mainWindow.on(event, applyTitleBarColors);
    }

    mainWindow.on('focus', () => gameData.refreshIfStale(FOCUS_REFRESH_MS));

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
};

const rendererUrl = (hash) =>
    typeof MAIN_WINDOW_VITE_DEV_SERVER_URL !== 'undefined'
        ? `${MAIN_WINDOW_VITE_DEV_SERVER_URL}#${hash}`
        : `app://./index.html#${hash}`;

let importOverlay = null;

function openImportOverlay({ state, onFinish, onCancel }) {
    const { workArea } = screen.getPrimaryDisplay();
    const width = 380;

    const overlayWindow = new BrowserWindow({
        width,
        height: 132,
        x: workArea.x + workArea.width - width - 24,
        y: workArea.y + 24,
        frame: false,
        resizable: false,
        maximizable: false,
        minimizable: false,
        fullscreenable: false,
        alwaysOnTop: true,
        focusable: false,
        skipTaskbar: true,
        show: false,
        icon: ICON_PATH,
        backgroundColor: titleBarColors.color,
        webPreferences: {
            preload: PRELOAD_PATH,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });

    const current = { state, onFinish, onCancel };
    const isCurrent = () => importOverlay === current;

    importOverlay = current;
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    overlayWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    overlayWindow.webContents.on('will-navigate', (event) => event.preventDefault());
    overlayWindow.once('ready-to-show', () => overlayWindow.showInactive());
    overlayWindow.on('closed', () => {
        if (!isCurrent()) return;

        importOverlay = null;
        onCancel();
    });
    overlayWindow.loadURL(rendererUrl('import-overlay'));

    return {
        show(next) {
            if (!isCurrent()) return;

            current.state = next;
            overlayWindow.webContents.send('import-overlay-state', next);
        },
        close() {
            if (isCurrent()) importOverlay = null;
            if (!overlayWindow.isDestroyed()) overlayWindow.close();
        },
    };
}

const showWindow = () => {
    if (!mainWindow) {
        createMainWindow();
        return;
    }

    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
};

const hideToTray = () => {
    if (!mainWindow) return;

    hidingToTray = true;
    mainWindow.close();
};

function createTray() {
    tray = new Tray(ICON_PATH);
    tray.setToolTip('Gacha Manager');
    tray.setContextMenu(
        Menu.buildFromTemplate([
            { label: 'Open', click: showWindow },
            { label: 'Quit', click: () => app.quit() },
        ]),
    );
    tray.on('click', showWindow);
    tray.on('double-click', showWindow);
}

// --- IPC Handlers ---

function handle(channel, handler) {
    ipcMain.handle(channel, async (_event, payload) => {
        try {
            return { success: true, data: await handler(payload) };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });
}

ipcMain.on('hideToTray', hideToTray);

ipcMain.on('setTitleBarColors', (_event, { color, symbolColor } = {}) => {
    const isColor = (value) => typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value);
    if (!isColor(color) || !isColor(symbolColor)) return;

    titleBarColors = { color, symbolColor };
    applyTitleBarColors();
});

handle('getGameData', () => gameData.current);

handle('getImageUrl', getImageUrl);

handle('clearImageCache', () => deleteCacheFiles(0));

handle('getAccountGroups', () => accounts.computeGroups());

handle('insertAccounts', (gameList) => accounts.insertAccounts(gameList));

handle('updateAccount', ({ gameName, id, changes }) => accounts.updateAccount(gameName, id, changes));

handle('deleteAccount', ({ gameName, id }) => accounts.deleteAccount(gameName, id));

handle('setTaskCompleted', ({ gameName, taskId, accountId, completed }) =>
    accounts.setTaskCompleted(gameName, taskId, accountId, completed),
);

handle('syncCalendarMonthlySubs', () => accounts.syncCalendarMonthlySubs());

handle('createCustomGame', () => accounts.createCustomGame());

handle('renameCustomGame', ({ gameKey, name }) => accounts.renameCustomGame(gameKey, name));

handle('deleteCustomGame', (gameKey) => accounts.deleteCustomGame(gameKey));

handle('addCustomTask', ({ gameKey, task }) => accounts.addCustomTask(gameKey, task));

handle('updateCustomTask', ({ gameKey, taskId, task }) => accounts.updateCustomTask(gameKey, taskId, task));

handle('deleteCustomTask', ({ gameKey, taskId }) => accounts.deleteCustomTask(gameKey, taskId));

handle('exportAccounts', exportAccountsToFile);

handle('importAccounts', importAccountsFromFile);

const pulls = createPullService({
    storage: createPullsFileStorage(PULLS_DIR),
    appVersion: app.getVersion(),
    getAbbr: (gameName) => gameData.current?.config?.[gameName]?.abbr,
    sources: {
        ...PULL_SOURCES,
        clipboard: createClipboardSource({ readText: () => clipboard.readText(), openOverlay: openImportOverlay }),
    },
});

const items = createItemsLoader({
    readCache: (abbr) => readJson(path.join(ITEMS_CACHE, `${abbr}.json`)),
    writeCache: (abbr, data) => writeJson(path.join(ITEMS_CACHE, `${abbr}.json`), data),
    ...(LAUNCH_OPTIONS.localDataDir && {
        readCache: () => Promise.reject(new Error('Skipped, using local game data')),
        writeCache: async () => {},
        readSource: (abbr) => readJson(path.join(LAUNCH_OPTIONS.localDataDir, itemsPath(abbr))),
    }),
});

handle('getItems', (gameName) => items.get(gameData.current?.config?.[gameName]?.abbr));

handle('getPulls', (query) => pulls.getPulls(query));

handle('findPullsOwner', (query) => pulls.findPullsOwner(query));

handle('fetchPulls', (query) => pulls.fetchPulls(query, (progress) => sendToWindow('pulls-import-progress', progress)));

handle('savePulls', (payload) => pulls.savePulls(payload));

handle('importOverlayAction', (action) => {
    const overlay = importOverlay;

    if (!overlay) return null;
    if (action === 'finish') overlay.onFinish();
    if (action === 'cancel') overlay.onCancel();

    return overlay.state;
});

handle('exportPulls', (query) => {
    const file = pulls.exportPulls(query);

    if (!file) return false;

    return saveWithDialog({
        defaultPath: path.join(app.getPath('documents'), file.fileName),
        filters: [{ name: 'Pull history', extensions: ['json'] }],
        contents: file.text,
    });
});

handle('savePullsImage', ({ fileName, bytes }) =>
    saveWithDialog({
        defaultPath: path.join(app.getPath('pictures'), fileName),
        filters: [{ name: 'PNG image', extensions: ['png'] }],
        contents: Buffer.from(bytes),
    }),
);

const VIDEO_TYPES = { mp4: 'MP4 video', webm: 'WebM video' };

handle('savePullsVideo', ({ fileName, bytes }) => {
    const extension = path.extname(String(fileName)).slice(1).toLowerCase();

    if (!VIDEO_TYPES[extension]) throw new Error('Unsupported video format');

    return saveWithDialog({
        defaultPath: path.join(app.getPath('videos'), path.basename(fileName)),
        filters: [{ name: VIDEO_TYPES[extension], extensions: [extension] }],
        contents: Buffer.from(bytes),
    });
});

handle('loadSettings', () => ({ ...store.store, launchAtStartup: isLaunchAtStartup() }));

handle('saveSettings', (settings) => {
    const result = accounts.saveSettings(settings);

    syncMonitoring();
    setupAutoUpdates();
    setLaunchAtStartup(settings?.launchAtStartup);

    return {
        ...result,
        restartRequired:
            store.get('hardwareAcceleration', DEFAULT_SETTINGS.hardwareAcceleration) !== HARDWARE_ACCELERATION,
    };
});

handle('getHardwareAcceleration', () => HARDWARE_ACCELERATION);

handle('getUpdateState', getUpdateState);

handle('downloadUpdate', downloadUpdate);

handle('installUpdate', () => {
    if (updateState.status !== 'ready') return;

    setImmediate(() => autoUpdater.quitAndInstall(true, true));
});

handle('dismissUpdate', () => {
    updateDismissed = true;
    setUpdateState({});
});

handle('openReleasesPage', () => shell.openExternal(RELEASES_URL));

handle('relaunchApp', () => {
    app.relaunch();
    app.quit();
});

// --- App Entry Point ---

async function startApp() {
    let initialData;

    try {
        initialData = await gameData.load();
    } catch (err) {
        dialog.showErrorBox('Startup failed', err.message);
        app.quit();
        return;
    }

    try {
        accounts = createAccountService({
            storage: createAccountsFileStorage(ACCOUNTS_FILE),
            settings: store,
        });
    } catch (err) {
        if (!err.userDeclined) {
            dialog.showErrorBox('Startup failed', err.message);
        }

        app.quit();
        return;
    }

    notifier = createDeadlineNotifier({
        computeGroups: (now) => accounts.computeGroups(now),
        enabledAccountIds: (key, gameName) => accounts.getAccountIds(key, gameName),
        notify: showDeadlineNotification,
    });

    accounts.onChange(notifier.refresh);
    accounts.setGameData(gameData.current);

    powerMonitor.on('resume', () => {
        accounts.syncCalendarMonthlySubs();
        notifier.refresh();
        gameData.refresh();
        refreshAssets();
        checkAppStatus();
    });

    accounts.syncCalendarMonthlySubs();

    setupAutoUpdates();

    registerProtocols();

    createMainWindow({ minimized: LAUNCH_OPTIONS.startup });

    appStarted = true;

    createTray();

    deleteCacheFiles().then(refreshAssets);

    syncMonitoring();

    checkAppStatus();

    startUsagePing();

    if (initialData.fromCache) gameData.refresh();

    setInterval(() => {
        gameData.refresh();
        refreshAssets();
        checkAppStatus();
    }, GAME_DATA_REFRESH_MS);
}

if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    app.on('second-instance', () => {
        if (appStarted) showWindow();
    });

    app.whenReady()
        .then(startApp)
        .catch((err) => {
            dialog.showErrorBox('Startup failed', err.message);
            app.quit();
        });
}

app.on('window-all-closed', () => {
    if (hidingToTray) return;

    stopMonitoring();

    if (process.platform !== 'darwin') {
        app.quit();
    }
});

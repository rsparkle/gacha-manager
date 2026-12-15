import { ref, computed } from 'vue';
import platform from '#platform';
import { moveInOrder, sortByGameOrder } from '../../shared/gameOrder.js';
import { useSettings } from './useSettings.js';

const { settings, saveSettings } = useSettings();

const gameConfig = ref(null);
const gameTasks = ref(null);
const independentEvents = ref([]);
const accountGroups = ref([]);

const accountsPerGame = computed(() =>
    sortByGameOrder(accountGroups.value, settings.value.gameOrder, (game) => game.name),
);

const gameNames = computed(() => [
    ...new Set([...Object.keys(gameConfig.value ?? {}), ...accountGroups.value.map((game) => game.name)]),
]);

function orderGames(items, nameOf) {
    return sortByGameOrder(items, settings.value.gameOrder, nameOf);
}

function moveGame(name, after) {
    const current = sortByGameOrder(gameNames.value, settings.value.gameOrder);
    const next = moveInOrder(gameNames.value, settings.value.gameOrder, name, after);

    if (next.join('\n') === current.join('\n')) return;

    settings.value.gameOrder = next;
    saveSettings(true);
}

const gamesWithAccounts = computed(() =>
    accountsPerGame.value.filter((game) => game.accounts.length > 0).map((game) => game.name),
);

const gamesWithoutAccounts = computed(() =>
    accountsPerGame.value.filter((game) => !game.custom && game.accounts.length === 0).map((game) => game.name),
);

async function loadGameData() {
    const { config, tasks, independentEvents: events } = await platform.gameData.load();

    independentEvents.value = events ?? [];
    gameConfig.value = config;
    gameTasks.value = tasks;
}

async function loadAccounts() {
    accountGroups.value = await platform.accounts.getGroups();
}

async function reloadAccountsAndSettings() {
    await Promise.all([loadAccounts(), useSettings().loadSettings()]);
}

async function changeAccounts(action) {
    const result = await action();

    await loadAccounts();

    return result;
}

async function changeAccountsAndSettings(action) {
    const result = await action();

    await reloadAccountsAndSettings();

    return result;
}

async function syncMonthlySubs() {
    await platform.accounts.syncCalendarMonthlySubs();
    await loadAccounts();
}

function insertAccounts(gameList) {
    return changeAccounts(() => platform.accounts.insert(gameList));
}

function updateAccount(gameName, id, changes) {
    return changeAccounts(() => platform.accounts.update(gameName, id, changes));
}

function deleteAccount(gameName, id) {
    return changeAccountsAndSettings(() => platform.accounts.remove(gameName, id));
}

function setTaskCompleted(gameName, accountId, taskId, completed) {
    return changeAccounts(() => platform.accounts.setTaskCompleted(gameName, accountId, taskId, completed));
}

function createCustomGame() {
    return changeAccounts(() => platform.accounts.createCustomGame());
}

function renameCustomGame(gameKey, name) {
    return changeAccounts(() => platform.accounts.renameCustomGame(gameKey, name));
}

function deleteCustomGame(gameKey) {
    return changeAccountsAndSettings(() => platform.accounts.deleteCustomGame(gameKey));
}

function addCustomTask(gameKey, task) {
    return changeAccounts(() => platform.accounts.addCustomTask(gameKey, task));
}

function updateCustomTask(gameKey, taskId, task) {
    return changeAccounts(() => platform.accounts.updateCustomTask(gameKey, taskId, task));
}

function deleteCustomTask(gameKey, taskId) {
    return changeAccounts(() => platform.accounts.deleteCustomTask(gameKey, taskId));
}

function exportAccounts() {
    return platform.accounts.exportToFile();
}

async function importAccounts() {
    const imported = await platform.accounts.importFromFile();

    if (imported) await reloadAccountsAndSettings();

    return imported;
}

export function useAccounts() {
    return {
        gameConfig,
        gameTasks,
        independentEvents,
        accountsPerGame,
        gamesWithAccounts,
        gamesWithoutAccounts,
        orderGames,
        moveGame,
        loadGameData,
        loadAccounts,
        reloadAccountsAndSettings,
        syncMonthlySubs,
        insertAccounts,
        updateAccount,
        deleteAccount,
        setTaskCompleted,
        createCustomGame,
        renameCustomGame,
        deleteCustomGame,
        addCustomTask,
        updateCustomTask,
        deleteCustomTask,
        exportAccounts,
        importAccounts,
    };
}

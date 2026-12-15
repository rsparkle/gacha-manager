import { CUSTOM_TYPE, KNOWN_TASK_TYPES } from './tasks.js';

export const REMINDER_TYPES = [...KNOWN_TASK_TYPES, CUSTOM_TYPE];
export const REMINDER_LEADS = ['urgent', 30, 60, 180, 360];

export const DEFAULT_SETTINGS = {
    theme: '',
    server: null,
    scheduleGames: null,
    gameOrder: null,
    monthlySubCheck: 'calendar',
    deadlineNotifications: {},
    monthlySubNotifications: {},
    pushNotifications: { lead: 'urgent', types: [...REMINDER_TYPES] },
    automaticDailies: {},
    checkGachaProcesses: false,
    automaticUpdates: false,
    hardwareAcceleration: false,
    favoriteGame: null,
    scheduleOthers: true,
    scheduleBirthdays: false,
    schedulePreviousLivestreams: true,
    pullsChart: 'patch',
    pullsMerge: false,
    shareCardPity: 30,
    galaxyAnimation: null,
    sidebarCollapsed: false,
    seenCodes: {},
    lastView: 'tasks',
};

export function migrateSettings(stored) {
    if (!stored || !('windowsNotifications' in stored)) return stored;

    const { windowsNotifications, ...rest } = stored;
    return { deadlineNotifications: windowsNotifications, ...rest };
}

export function scheduleGamesWith(shown, game) {
    if (game.custom || !Array.isArray(shown) || shown.includes(game.name)) return null;

    return [...shown, game.name];
}

export function normalizePushNotifications(value) {
    const { lead, types } = DEFAULT_SETTINGS.pushNotifications;

    return {
        lead: REMINDER_LEADS.includes(value?.lead) ? value.lead : lead,
        types: Array.isArray(value?.types)
            ? [...new Set(value.types.filter((type) => typeof type === 'string' && type !== ''))]
            : [...types],
    };
}

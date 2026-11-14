export const ASSETS_BASE = 'https://raw.githubusercontent.com/rsparkle/gacha-manager-assets/refs/heads/main';

export const GAME_CONFIG_VERSION = 2;
export const GAME_TASKS_VERSION = 1;
export const INDEPENDENT_EVENTS_VERSION = 1;

export const GAME_CONFIG_PATH = `game-config/v${GAME_CONFIG_VERSION}.json`;
export const GAME_TASKS_PATH = `game-tasks/v${GAME_TASKS_VERSION}.json`;
export const INDEPENDENT_EVENTS_PATH = `independent-events/v${INDEPENDENT_EVENTS_VERSION}.json`;
export const STATUS_PATH = 'status.json';

export const ITEMS_VERSION = 1;
export const itemsPath = (abbr) => `items/v${ITEMS_VERSION}/${abbr.toLowerCase()}.json`;

export const SCHEDULE_SERVERS = ['America', 'Europe', 'Asia'];

export const serverForUid = (servers, uid) =>
    Object.entries(servers ?? {})
        .flatMap(([name, server]) => (server.uid_prefix ?? []).map((prefix) => [name, prefix]))
        .filter(([, prefix]) => uid.startsWith(prefix))
        .sort(([, a], [, b]) => b.length - a.length)[0]?.[0];

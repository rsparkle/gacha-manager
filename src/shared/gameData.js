export const ASSETS_BASE = 'https://rsparkle.github.io/gacha-manager-assets';

export const GAME_CONFIG_VERSION = 3;
export const GAME_TASKS_VERSION = 1;
export const INDEPENDENT_EVENTS_VERSION = 1;
export const ASSETS_MANIFEST_VERSION = 1;

export const GAME_CONFIG_PATH = `game-config/v${GAME_CONFIG_VERSION}.json`;
export const GAME_TASKS_PATH = `game-tasks/v${GAME_TASKS_VERSION}.json`;
export const INDEPENDENT_EVENTS_PATH = `independent-events/v${INDEPENDENT_EVENTS_VERSION}.json`;
export const ASSETS_MANIFEST_PATH = `assets-manifest/v${ASSETS_MANIFEST_VERSION}.json`;
export const STATUS_PATH = 'status.json';

export const ITEMS_VERSION = 1;
export const itemsPath = (abbr) => `game-items/v${ITEMS_VERSION}/${abbr.toLowerCase()}.json`;

export const SCHEDULE_SERVERS = ['America', 'Europe', 'Asia'];

export const serverForUid = (servers, uid) =>
    Object.entries(servers ?? {})
        .flatMap(([name, server]) => (server.uid_prefix ?? []).map((prefix) => [name, prefix]))
        .filter(([, prefix]) => uid.startsWith(prefix))
        .sort(([, a], [, b]) => b.length - a.length)[0]?.[0];

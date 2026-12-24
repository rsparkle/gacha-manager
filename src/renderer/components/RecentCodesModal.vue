<template>
    <Transition name="codes">
        <div v-if="open" class="codes-overlay" @click.self="close">
            <div class="codes-modal" role="dialog" aria-labelledby="codes-title">
                <div class="codes-header">
                    <h2 id="codes-title" class="codes-title">Recent Codes</h2>
                    <button class="codes-close" aria-label="Close" @click="close">×</button>
                </div>

                <nav class="codes-tabs">
                    <template v-for="(tab, index) in games" :key="tab.name">
                        <span
                            v-if="index > 0 && games[index - 1].tracked && !tab.tracked"
                            class="codes-tabs-divider"
                            aria-hidden="true"
                        />
                        <button
                            class="codes-tab"
                            :class="{ active: selectedGame === tab.name, empty: tab.codes.length === 0 }"
                            :style="{ '--game-color': tab.color }"
                            :title="tab.name"
                            @click="selectedGame = tab.name"
                        >
                            <img v-if="icons[tab.name]" class="codes-tab-icon" :src="icons[tab.name]" :alt="tab.abbr" />
                            <span v-else class="codes-tab-fallback">{{ tab.abbr }}</span>
                            <span v-if="tab.unseen" class="urgent-orb" />
                        </button>
                    </template>
                </nav>

                <div ref="body" class="codes-body">
                    <template v-for="tab in games" :key="tab.name">
                        <ul
                            v-if="tab.codes.length > 0"
                            class="codes-list"
                            :class="{ inactive: tab.name !== selectedGame }"
                        >
                            <li
                                v-for="entry in tab.codes"
                                :key="entry.code"
                                class="code-row"
                                :class="{ mismatch: isMismatch(tab, entry) }"
                            >
                                <span class="code-main">
                                    <span class="code-value">{{ entry.code }}</span>
                                    <span v-if="isNew(tab, entry)" class="urgent-orb" title="New" />
                                    <span
                                        v-if="entry.servers?.length"
                                        class="code-servers"
                                        :title="`Only works on ${entry.servers.join(', ')}`"
                                    >
                                        {{ entry.servers.join(', ') }}
                                    </span>
                                </span>
                                <span
                                    v-if="entry.deadline"
                                    class="code-deadline"
                                    :class="{ soon: isSoon(entry.deadline) }"
                                >
                                    {{ timeLeft(entry.deadline) }}
                                </span>
                                <div class="code-actions">
                                    <ReportFlag
                                        :context="{
                                            game: tab.name,
                                            topic: 'codes',
                                            targetId: entry.code,
                                            targetLabel: entry.code,
                                        }"
                                    />
                                    <button
                                        class="code-icon"
                                        :class="{ done: copiedCode === entry.code }"
                                        :title="copiedCode === entry.code ? 'Copied' : 'Copy code'"
                                        @click="copyCode(entry.code)"
                                    >
                                        <svg
                                            v-if="copiedCode === entry.code"
                                            width="14"
                                            height="14"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="2.4"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                        >
                                            <polyline points="20 6 9 17 4 12" />
                                        </svg>
                                        <svg
                                            v-else
                                            width="14"
                                            height="14"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="2.2"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                        >
                                            <rect x="9" y="9" width="13" height="13" rx="2" />
                                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                                        </svg>
                                    </button>
                                    <a
                                        v-if="redeemUrl(tab.name, entry.code)"
                                        class="code-icon"
                                        :href="redeemUrl(tab.name, entry.code)"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title="Redeem on the website"
                                    >
                                        <svg
                                            width="14"
                                            height="14"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="2.2"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                        >
                                            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                                            <polyline points="15 3 21 3 21 9" />
                                            <line x1="10" y1="14" x2="21" y2="3" />
                                        </svg>
                                    </a>
                                </div>
                            </li>
                        </ul>

                        <p v-else class="codes-empty" :class="{ inactive: tab.name !== selectedGame }">
                            Nothing to redeem right now
                        </p>
                    </template>
                </div>
            </div>
        </div>
    </Transition>
</template>

<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import platform from '#platform';
import ReportFlag from './ReportFlag.vue';
import { useAccounts } from '../composables/useAccounts.js';
import { useNotification } from '../composables/useNotification.js';
import { useSettings } from '../composables/useSettings.js';
import {
    accountServers,
    activeCodes as activeCodesAt,
    hasUnseenGameCodes,
    isServerMismatch,
    isUnseenCode,
    markGameCodesSeen,
} from '../lib/codes.js';
import { formatCountdown, slugify } from '../../shared/format.js';

const SOON_MS = 86_400_000;

const props = defineProps({
    open: { type: Boolean, default: false },
    game: { type: String, default: null },
});

const emit = defineEmits(['close']);

const { gameConfig, gamesWithAccounts, accountsPerGame } = useAccounts();
const { createNotification } = useNotification();
const { settings, saveSettings } = useSettings();

const selectedGame = ref(null);
const body = ref(null);
const now = ref(Date.now());
const copiedCode = ref(null);
const icons = ref({});
const seenAtOpen = ref({});
let copiedTimeout;

const activeCodes = (config) => activeCodesAt(config, now.value);

const markCodesSeen = (name) => {
    if (!gameConfig.value || !name) return;

    const seenCodes = markGameCodesSeen(gameConfig.value, settings.value.seenCodes, name, now.value);

    if (JSON.stringify(seenCodes) === JSON.stringify(settings.value.seenCodes ?? {})) return;

    settings.value.seenCodes = seenCodes;
    saveSettings(true);
};

const serversByGame = computed(() =>
    Object.fromEntries(accountsPerGame.value.map((game) => [game.name, accountServers(game.accounts)])),
);

const isMismatch = (tab, entry) => isServerMismatch(entry, tab.servers);

const isNew = (tab, entry) => tab.tracked && isUnseenCode(entry, tab.servers, seenAtOpen.value[tab.name]);

const games = computed(() =>
    Object.entries(gameConfig.value ?? {})
        .map(([name, config]) => {
            const codes = activeCodes(config);
            const tracked = gamesWithAccounts.value.includes(name);
            const servers = serversByGame.value[name] ?? [];

            return {
                name,
                abbr: config.abbr ?? name,
                color: config.color ?? 'var(--accent)',
                codes,
                tracked,
                servers,
                unseen: tracked && hasUnseenGameCodes(codes, servers, settings.value.seenCodes?.[name]),
            };
        })
        .sort((a, b) => b.tracked - a.tracked),
);

const loadIcons = () =>
    Promise.all(
        games.value
            .filter((game) => !icons.value[game.name])
            .map(async (game) => {
                const url = await platform.images.getUrl(`games/${slugify(game.name)}_icon.webp`);

                if (url) icons.value[game.name] = url;
            }),
    );

const close = () => emit('close');

const onKeydown = (event) => {
    if (event.key === 'Escape') close();
};

watch(
    () => props.open,
    (open) => {
        if (open) {
            now.value = Date.now();
            seenAtOpen.value = { ...settings.value.seenCodes };
            const current = games.value.find((game) => game.name === props.game);
            selectedGame.value = (
                current?.unseen ? current : (games.value.find((game) => game.unseen) ?? current ?? games.value[0])
            )?.name;
            document.addEventListener('keydown', onKeydown);
            loadIcons();
            markCodesSeen(selectedGame.value);
        } else {
            document.removeEventListener('keydown', onKeydown);
        }
    },
    { immediate: true },
);

watch(selectedGame, (game) => {
    if (body.value) body.value.scrollTop = 0;
    if (props.open) markCodesSeen(game);
});

onUnmounted(() => {
    document.removeEventListener('keydown', onKeydown);
    clearTimeout(copiedTimeout);
});

const timeLeft = (deadline) => `${formatCountdown(Date.parse(deadline) - now.value)} left`;

const isSoon = (deadline) => Date.parse(deadline) - now.value < SOON_MS;

const redeemUrl = (game, code) => {
    const url = gameConfig.value?.[game]?.redemption_codes_url;

    return url ? url.replace('{code}', encodeURIComponent(code)) : null;
};

const copyCode = async (code) => {
    try {
        await navigator.clipboard.writeText(code);
    } catch {
        createNotification('error', "Couldn't copy the code", 2000);
        return;
    }

    copiedCode.value = code;
    clearTimeout(copiedTimeout);
    copiedTimeout = setTimeout(() => {
        copiedCode.value = null;
    }, 1500);
};
</script>

<style scoped>
.codes-overlay {
    position: fixed;
    inset: 0;
    z-index: 200;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--overlay);
}

.codes-modal {
    display: flex;
    flex-direction: column;
    width: min(400px, 90vw);
    max-height: 80vh;
    border: 1px solid var(--border-hover);
    border-radius: 10px;
    background: var(--bg);
    box-shadow: var(--shadow-modal);
}

.codes-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px 2px 20px;
}

.codes-title {
    margin: 0;
    color: var(--muted);
    font-size: 12px;
    font-weight: 600;
}

.codes-close {
    padding: 2px 4px;
    border: none;
    background: transparent;
    color: var(--muted);
    cursor: pointer;
    font-size: 20px;
    line-height: 1;
    transition: color 120ms;
}

@media (hover: hover) {
    .codes-close:hover {
        color: var(--text);
    }
}

.codes-tabs {
    display: flex;
    gap: 2px;
    padding: 4px 14px 0;
    border-bottom: 1px solid var(--border);
}

.codes-tab {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: -1px;
    padding: 8px 6px 10px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    cursor: pointer;
    transition: border-color 120ms ease;
}

.codes-tabs-divider {
    flex-shrink: 0;
    align-self: center;
    width: 2px;
    height: 20px;
    margin: 0 6px 1px;
    border-radius: 1px;
    background: var(--accent);
}

.codes-tab-icon {
    width: 26px;
    height: 26px;
    border-radius: 6px;
    object-fit: cover;
    opacity: 0.7;
    transition:
        opacity 120ms ease,
        filter 120ms ease;
}

.codes-tab-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    color: var(--muted2);
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
}

@media (hover: hover) {
    .codes-tab:hover .codes-tab-icon {
        opacity: 1;
    }
}

.codes-tab.empty .codes-tab-icon {
    filter: grayscale(1);
    opacity: 0.35;
}

.codes-tab.active {
    border-bottom-color: var(--game-color);
}

.codes-tab .urgent-orb {
    position: absolute;
    top: 5px;
    right: 3px;
    box-shadow:
        0 0 0 2px var(--bg),
        0 0 6px var(--orb, var(--urgent));
}

.codes-tab .urgent-orb::before,
.code-main .urgent-orb::before {
    display: none;
}

.codes-tab.active .codes-tab-icon {
    filter: none;
    opacity: 1;
}

.codes-body {
    display: grid;
    min-height: 0;
    overflow-y: auto;
}

.codes-list,
.codes-empty {
    grid-area: 1 / 1;
}

.codes-list.inactive,
.codes-empty.inactive {
    visibility: hidden;
}

.codes-list {
    align-self: start;
    margin: 0;
    padding: 8px;
    list-style: none;
}

.code-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 6px 6px 12px;
    border-radius: 6px;
    transition: background-color 120ms ease;
}

@media (hover: hover) {
    .code-row:hover {
        background: var(--panel-hover);
    }
}

.code-main {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
}

.code-value {
    min-width: 0;
    overflow: hidden;
    color: var(--text);
    font-family: var(--font-mono);
    font-size: 13px;
    letter-spacing: 0.04em;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.code-servers {
    flex-shrink: 0;
    max-width: 40%;
    overflow: hidden;
    padding: 1px 6px;
    border: 1px solid var(--border-hover);
    border-radius: 6px;
    color: var(--muted2);
    font-size: 10px;
    font-weight: 700;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.code-row.mismatch .code-value,
.code-row.mismatch .code-deadline {
    opacity: 0.4;
}

.code-deadline {
    flex-shrink: 0;
    color: var(--muted);
    font-size: 11px;
}

.code-deadline.soon {
    color: var(--urgent);
}

.code-actions {
    display: flex;
    flex-shrink: 0;
}

.code-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
    cursor: pointer;
    transition: color 120ms ease;
}

@media (hover: hover) {
    .code-icon:hover {
        color: var(--text);
    }
}

.code-icon.done {
    color: var(--accent);
}

.code-icon:focus-visible,
.codes-tab:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
}

.codes-empty {
    margin: 0;
    padding: 28px 20px;
    color: var(--muted);
    font-size: 12px;
    text-align: center;
}

.codes-enter-active,
.codes-leave-active {
    transition: opacity 120ms;
}

.codes-enter-from,
.codes-leave-to {
    opacity: 0;
}
</style>

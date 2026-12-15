<template>
    <Transition name="confirm">
        <div v-if="showSettings" class="settings-overlay" @click.self="closeSettings">
            <div class="settings-modal">
                <div class="settings-header">
                    <h1 class="settings-title">Settings</h1>
                    <button class="settings-close" aria-label="Close" @click="closeSettings">×</button>
                </div>

                <div class="settings-body">
                    <div v-if="desktop" class="settings-section settings-section--plain">
                        <div class="settings-row">
                            <div class="settings-row-label">
                                <span class="settings-row-title">Automatic Updates</span>
                                <small>Download and install new versions in the background</small>
                            </div>
                            <label class="toggle">
                                <input v-model="draft.automaticUpdates" type="checkbox" />
                                <span class="toggle-box">
                                    <svg class="toggle-check" viewBox="0 0 16 16" width="10" height="10">
                                        <path
                                            d="M2 8.5L6 12L14 3"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="2.2"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                        />
                                    </svg>
                                </span>
                            </label>
                        </div>
                    </div>

                    <div v-if="desktop" class="settings-section settings-section--plain">
                        <div class="settings-row">
                            <div class="settings-row-label">
                                <span class="settings-row-title">Start Automatically</span>
                                <small>Launch when your computer starts</small>
                            </div>
                            <label class="toggle">
                                <input v-model="draft.launchAtStartup" type="checkbox" />
                                <span class="toggle-box">
                                    <svg class="toggle-check" viewBox="0 0 16 16" width="10" height="10">
                                        <path
                                            d="M2 8.5L6 12L14 3"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="2.2"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                        />
                                    </svg>
                                </span>
                            </label>
                        </div>
                    </div>

                    <div v-if="desktop" class="settings-section settings-section--plain">
                        <div class="settings-row">
                            <div class="settings-row-label">
                                <span class="settings-row-title">Hardware Acceleration</span>
                                <small
                                    >For smoother animations (but uses more memory in the background). Requires a
                                    restart</small
                                >
                            </div>
                            <label class="toggle">
                                <input v-model="draft.hardwareAcceleration" type="checkbox" />
                                <span class="toggle-box">
                                    <svg class="toggle-check" viewBox="0 0 16 16" width="10" height="10">
                                        <path
                                            d="M2 8.5L6 12L14 3"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="2.2"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                        />
                                    </svg>
                                </span>
                            </label>
                        </div>
                    </div>

                    <div v-if="push" class="settings-section settings-section--plain">
                        <div class="settings-row">
                            <div class="settings-row-label">
                                <span class="settings-row-title">Push notifications</span>
                                <small>Get task reminders on this device, even when Gacha Manager is closed</small>
                            </div>
                            <label class="toggle" :class="{ busy: pushBusy }">
                                <input
                                    type="checkbox"
                                    :checked="pushStatus === 'on'"
                                    :disabled="pushBusy || !pushAvailable"
                                    @click.prevent="togglePush"
                                />
                                <span v-if="pushBusy" class="push-spinner" aria-hidden="true"></span>
                                <span v-else class="toggle-box">
                                    <svg class="toggle-check" viewBox="0 0 16 16" width="10" height="10">
                                        <path
                                            d="M2 8.5L6 12L14 3"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="2.2"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                        />
                                    </svg>
                                </span>
                            </label>
                        </div>

                        <p v-if="pushHint" class="push-hint">{{ pushHint }}</p>

                        <template v-if="pushStatus === 'on'">
                            <p class="push-options-title">Remind me</p>
                            <div class="radio-group">
                                <label v-for="lead in REMINDER_LEADS" :key="lead">
                                    <input
                                        v-model="draft.pushNotifications.lead"
                                        type="radio"
                                        name="pushLead"
                                        :value="lead"
                                    />
                                    {{ leadLabel(lead) }}
                                </label>
                            </div>

                            <p class="push-options-title">For these tasks</p>
                            <div class="push-types">
                                <button
                                    v-for="type in pushTypes"
                                    :key="type"
                                    type="button"
                                    class="text-toggle"
                                    :class="{ active: draft.pushNotifications.types.includes(type) }"
                                    :aria-pressed="draft.pushNotifications.types.includes(type)"
                                    @click="togglePushType(type)"
                                >
                                    {{ type === CUSTOM_TYPE ? 'Custom tasks' : type }}
                                </button>
                            </div>
                        </template>
                    </div>

                    <div class="settings-section settings-section--plain">
                        <div class="settings-row">
                            <div class="settings-row-label">
                                <span class="settings-row-title">Monthly Sub Tracking</span>
                                <small>Choose when to reduce the remaining day count</small>
                            </div>
                        </div>

                        <div class="radio-group">
                            <label>
                                <input
                                    v-model="draft.monthlySubCheck"
                                    type="radio"
                                    name="monthlySubCheck"
                                    value="calendar"
                                />
                                Count each calendar day even when the app is closed
                            </label>

                            <label>
                                <input
                                    v-model="draft.monthlySubCheck"
                                    type="radio"
                                    name="monthlySubCheck"
                                    value="dailyTask"
                                />
                                Count a day only when its daily task is checked
                            </label>
                        </div>
                    </div>

                    <div v-if="desktop" class="settings-section settings-section--plain">
                        <div class="settings-row">
                            <div class="settings-row-label">
                                <span class="settings-row-title">Auto-complete dailies</span>
                                <small>Look for active game processes to automatically check daily tasks</small>
                            </div>
                            <label class="toggle">
                                <input v-model="draft.checkGachaProcesses" type="checkbox" />
                                <span class="toggle-box">
                                    <svg class="toggle-check" viewBox="0 0 16 16" width="10" height="10">
                                        <path
                                            d="M2 8.5L6 12L14 3"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="2.2"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                        />
                                    </svg>
                                </span>
                            </label>
                        </div>
                    </div>

                    <div v-if="desktop" class="settings-section settings-section--plain">
                        <div class="settings-row">
                            <div class="settings-row-label">
                                <span class="settings-row-title">Cached assets</span>
                                <small>Remove downloaded images stored locally</small>
                            </div>
                            <button type="button" class="delete-cache-btn" @click="deleteCacheAssets()">
                                Delete cache
                            </button>
                        </div>
                    </div>

                    <div class="settings-section settings-section--plain">
                        <div class="settings-row">
                            <div class="settings-row-label">
                                <span class="settings-row-title">Accounts backup</span>
                                <small>Save your accounts to a file, or load them on another device or browser</small>
                            </div>
                            <div class="backup-actions">
                                <button type="button" class="backup-btn" @click="exportBackup">Export</button>
                                <button type="button" class="backup-btn" @click="importBackup">Import</button>
                            </div>
                        </div>
                    </div>

                    <div
                        ref="scheduleGamesSection"
                        class="settings-section"
                        :class="{ 'settings-section--highlight': highlighted === 'scheduleGames' }"
                    >
                        <p class="settings-section-title">Schedule games</p>
                        <p class="settings-section-desc">Choose which games show up in the schedule</p>
                        <div class="schedule-games">
                            <button
                                v-for="game in scheduleGames"
                                :key="game.name"
                                type="button"
                                class="schedule-game"
                                :class="{ active: isScheduleGameOn(game.name) }"
                                :style="{ '--gc': game.color }"
                                :aria-pressed="isScheduleGameOn(game.name)"
                                @click="toggleScheduleGame(game.name)"
                            >
                                <img
                                    v-if="gameIcons[game.name]"
                                    :src="gameIcons[game.name]"
                                    alt=""
                                    class="schedule-game-icon"
                                />
                                <span class="schedule-game-name">{{ game.name }}</span>
                            </button>
                        </div>
                        <p class="settings-section-desc schedule-options-desc">Choose what to show in the schedule</p>
                        <label class="schedule-option">
                            <span class="toggle">
                                <input v-model="draft.schedulePreviousLivestreams" type="checkbox" />
                                <span class="toggle-box">
                                    <svg class="toggle-check" viewBox="0 0 16 16" width="10" height="10">
                                        <path
                                            d="M2 8.5L6 12L14 3"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="2.2"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                        />
                                    </svg>
                                </span>
                            </span>
                            Past livestreams
                        </label>
                    </div>

                    <div class="settings-section">
                        <p class="settings-section-title">Account settings</p>
                        <p class="settings-section-desc">Configure automatic dailies and notifications per account</p>
                        <div class="game-groups">
                            <div v-for="game in trackedGames" :key="game.name" class="game-group">
                                <div class="account-grid">
                                    <div v-for="account in game.accounts" :key="account.id" class="account-chip-row">
                                        <img
                                            v-if="gameIcons[game.name]"
                                            :src="gameIcons[game.name]"
                                            :alt="game.displayName ?? game.name"
                                            :title="game.displayName ?? game.name"
                                            class="account-game-icon"
                                        />
                                        <span
                                            v-else
                                            class="account-game-letter"
                                            :title="game.displayName ?? game.name"
                                            >{{ (game.displayName ?? game.name).charAt(0) }}</span
                                        >
                                        <span class="account-chip-label">{{ accountName(account) }}</span>
                                        <span v-if="account.server" class="account-chip-server">{{
                                            account.server
                                        }}</span>
                                        <div class="chip-toggles">
                                            <button
                                                v-if="!game.custom && (!desktop || draft.checkGachaProcesses)"
                                                type="button"
                                                class="text-toggle"
                                                :class="{
                                                    active: draft.automaticDailies[game.name]?.includes(account.id),
                                                }"
                                                :title="
                                                    desktop
                                                        ? 'Mark dailies done when the game is detected running'
                                                        : 'Only supported in the Windows app'
                                                "
                                                :disabled="!desktop"
                                                @click="toggleSetting(draft.automaticDailies, game.name, account.id)"
                                            >
                                                Auto
                                            </button>
                                            <button
                                                type="button"
                                                class="text-toggle"
                                                :class="{
                                                    active: draft.deadlineNotifications[game.name]?.includes(
                                                        account.id,
                                                    ),
                                                }"
                                                title="Notify when tasks are near their deadline"
                                                @click="
                                                    toggleSetting(draft.deadlineNotifications, game.name, account.id)
                                                "
                                            >
                                                Tasks
                                            </button>
                                            <span v-if="!game.custom" class="sub-slot" :class="{ wide: anySubDays }">
                                                <span
                                                    class="sub-pill"
                                                    :class="{
                                                        split: hasSubDays(game, account),
                                                        active: isSubOn(game, account),
                                                        editing: subEdit.isEditing(subKey(game, account)),
                                                    }"
                                                >
                                                    <button
                                                        type="button"
                                                        class="text-toggle"
                                                        :class="{ active: isSubOn(game, account) }"
                                                        title="Notify when the monthly sub is about to run out"
                                                        @click="
                                                            toggleSetting(
                                                                draft.monthlySubNotifications,
                                                                game.name,
                                                                account.id,
                                                            )
                                                        "
                                                    >
                                                        Monthly Sub
                                                    </button>
                                                    <label
                                                        v-if="subEdit.isEditing(subKey(game, account))"
                                                        class="sub-days"
                                                    >
                                                        <input
                                                            :ref="(el) => (subEdit.input = el)"
                                                            v-model="subEdit.value"
                                                            class="sub-days-input"
                                                            type="number"
                                                            min="0"
                                                            step="1"
                                                            inputmode="numeric"
                                                            aria-label="Monthly sub days left"
                                                            @keydown.enter.prevent="subEdit.commit()"
                                                            @keydown.esc.prevent.stop="subEdit.cancel()"
                                                            @blur="subEdit.finish()"
                                                        />
                                                    </label>
                                                    <button
                                                        v-else-if="hasSubDays(game, account)"
                                                        type="button"
                                                        class="sub-days sub-days-value"
                                                        :class="{
                                                            urgent: isMonthlySubUrgent(savedSubDays(account)),
                                                        }"
                                                        title="Monthly sub days left, click to edit"
                                                        @click="subEdit.start(subKey(game, account))"
                                                    >
                                                        {{ savedSubDays(account) }}
                                                    </button>
                                                </span>
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="settings-footer">
                    <button class="cancel-btn" @click="closeSettings">Cancel</button>
                    <button class="apply-btn" @click="saveChanges">Apply changes</button>
                </div>
            </div>
        </div>
    </Transition>
</template>

<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue';
import platform from '#platform';
import { useNotification } from '../composables/useNotification.js';
import { useSettings } from '../composables/useSettings.js';
import { useAccounts } from '../composables/useAccounts.js';
import { useConfirm } from '../composables/useConfirm.js';
import { useInlineEdit } from '../composables/useInlineEdit.js';
import { clearIconUrls } from '../lib/iconUrls.js';
import { OTHERS, OTHERS_COLOR } from '../lib/scheduleProcessor.js';
import { accountName, slugify } from '../../shared/format.js';
import { CUSTOM_TYPE, isMonthlySubUrgent } from '../../shared/tasks.js';
import { reminderTypes } from '../../shared/pushReminders.js';
import { REMINDER_LEADS } from '../../shared/settings.js';

const HIGHLIGHT_MS = 1600;

const leadLabel = (lead) => {
    if (lead === 'urgent') return 'When most of the time is up, same as the Windows app';
    if (lead < 60) return `${lead} minutes before the deadline`;

    return `${lead / 60} ${lead === 60 ? 'hour' : 'hours'} before the deadline`;
};

const { settings, showSettings, settingsFocus, toggleSetting, saveSettings } = useSettings();
const { createNotification } = useNotification();
const {
    accountsPerGame,
    gameConfig,
    gameTasks,
    independentEvents,
    gamesWithAccounts,
    orderGames,
    loadAccounts,
    exportAccounts,
    importAccounts,
    updateAccount,
} = useAccounts();
const { confirm } = useConfirm();
const desktop = platform.desktop;
const push = platform.push;
const pushStatus = ref('off');
const pushBusy = ref(false);
const pushAvailable = computed(() => pushStatus.value === 'on' || pushStatus.value === 'off');
const pushHint = computed(() => push?.hints[pushStatus.value]);
const pushTypes = computed(() => reminderTypes(gameTasks.value));
const draft = ref(null);
const highlighted = ref(null);
const scheduleGamesSection = ref(null);
const gameIcons = reactive({});
let highlightTimeout;

const sections = { scheduleGames: scheduleGamesSection };

const scheduleGames = computed(() => [
    ...orderGames(
        Object.entries(gameConfig.value ?? {}).map(([name, config]) => ({ name, color: config.color })),
        (game) => game.name,
    ),
    ...(independentEvents.value.length ? [{ name: OTHERS, color: OTHERS_COLOR }] : []),
]);

const scheduleSelection = () =>
    Array.isArray(draft.value.scheduleGames) ? draft.value.scheduleGames : gamesWithAccounts.value;

const isScheduleGameOn = (name) =>
    name === OTHERS ? draft.value.scheduleOthers !== false : scheduleSelection().includes(name);

const toggleScheduleGame = (name) => {
    if (name === OTHERS) {
        draft.value.scheduleOthers = draft.value.scheduleOthers === false;
        return;
    }

    const selection = scheduleSelection();

    draft.value.scheduleGames = selection.includes(name)
        ? selection.filter((game) => game !== name)
        : [...selection, name];
};

const subKey = (game, account) => `${game.name}:${account.id}`;

const savedSubDays = (account) => Number(account.monthlySubRemaining ?? 0);

const trackedGames = computed(() => accountsPerGame.value.filter((game) => game.accounts.length > 0));

const subAccounts = computed(() =>
    accountsPerGame.value
        .filter((game) => !game.custom)
        .flatMap((game) => game.accounts.map((account) => ({ game, account, key: subKey(game, account) }))),
);

const subEdit = useInlineEdit({
    read: (key) => savedSubDays(subAccounts.value.find((item) => item.key === key).account),
    save: async (raw, key) => {
        const days = Number(raw);

        if (!Number.isInteger(days) || days < 0) {
            createNotification('error', 'Enter a valid number of days', 2000);
            return false;
        }

        const { game, account } = subAccounts.value.find((item) => item.key === key);

        if (days === savedSubDays(account)) return true;

        try {
            await updateAccount(game.name, account.id, { monthlySubRemaining: days });
            return true;
        } catch (err) {
            createNotification('error', `Error: ${err.message}`, 2500);
            return false;
        }
    },
});

const hasSubDays = (game, account) => savedSubDays(account) > 0 || subEdit.isEditing(subKey(game, account));

const isSubOn = (game, account) => draft.value.monthlySubNotifications[game.name]?.includes(account.id);

const anySubDays = computed(() => subAccounts.value.some(({ game, account }) => hasSubDays(game, account)));

const resetDraft = () => {
    draft.value = JSON.parse(JSON.stringify(settings.value));
    subEdit.cancel();
};

const loadGameIcons = () =>
    Promise.all(
        scheduleGames.value
            .filter((game) => game.name !== OTHERS && !gameIcons[game.name])
            .map(async (game) => {
                const url = await platform.images.getUrl(`games/${slugify(game.name)}_icon.webp`);

                if (url) gameIcons[game.name] = url;
            }),
    );

const focusSection = () => {
    const key = settingsFocus.value;
    const section = sections[key]?.value;

    settingsFocus.value = null;

    if (!section) return;

    section.scrollIntoView({ block: 'center' });
    highlighted.value = key;
    clearTimeout(highlightTimeout);
    highlightTimeout = setTimeout(() => {
        highlighted.value = null;
    }, HIGHLIGHT_MS);
};

watch(
    showSettings,
    async (open) => {
        if (!open) {
            highlighted.value = null;
            return;
        }

        resetDraft();
        loadGameIcons();
        loadPushState();
        await nextTick();
        focusSection();
    },
    { immediate: true },
);

const closeSettings = () => {
    showSettings.value = false;
};

const saveChanges = async () => {
    const accelerationChanged = draft.value.hardwareAcceleration !== settings.value.hardwareAcceleration;
    const response = await saveSettings(false, draft.value);

    if (!response) return;

    showSettings.value = false;

    if (response.accountsChanged) await loadAccounts();

    if (
        accelerationChanged &&
        response.restartRequired &&
        (await confirm('Restart now to apply the hardware acceleration change?', {
            confirmText: 'Restart',
            cancelText: 'Later',
        }))
    ) {
        desktop.relaunch();
    }
};

const deleteCacheAssets = async () => {
    try {
        await desktop.clearImageCache();
        clearIconUrls();
        createNotification('success', 'Cache deleted!', 1000);
    } catch (err) {
        createNotification('error', `Error: ${err.message}`, 2000);
    }
};

const loadPushState = async () => {
    if (push) pushStatus.value = await push.status();
};

const togglePush = async () => {
    if (pushBusy.value || !pushAvailable.value) return;

    pushBusy.value = true;

    try {
        if (pushStatus.value === 'on') {
            await push.disable();
        } else {
            await push.enable();
            createNotification('success', 'Push notifications are on for this device', 2000);
        }
    } catch (err) {
        createNotification('error', err.message, 3000);
    } finally {
        await loadPushState();
        pushBusy.value = false;
    }
};

const togglePushType = (type) => {
    const types = draft.value.pushNotifications.types;

    draft.value.pushNotifications.types = types.includes(type)
        ? types.filter((item) => item !== type)
        : [...types, type];
};

const exportBackup = async () => {
    try {
        if (await exportAccounts()) createNotification('success', 'Accounts exported!', 1500);
    } catch (err) {
        createNotification('error', `Error: ${err.message}`, 2500);
    }
};

const importBackup = async () => {
    const ok = await confirm('Importing replaces all your current accounts with the ones in the file. Continue?', {
        confirmText: 'Import',
    });

    if (!ok) return;

    try {
        if (!(await importAccounts())) return;

        resetDraft();
        createNotification('success', 'Accounts imported!', 1500);
    } catch (err) {
        createNotification('error', `Error: ${err.message}`, 2500);
    }
};
</script>

<style scoped>
.settings-overlay {
    position: fixed;
    inset: 0;
    z-index: 200;
    background: var(--overlay);
    display: flex;
    align-items: center;
    justify-content: center;
}

.settings-modal {
    width: min(660px, 90vw);
    max-height: 82vh;
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--panel);
    box-shadow: var(--shadow-modal);
    display: flex;
    flex-direction: column;
    overflow: hidden;
}

.settings-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 26px 32px 6px;
    flex-shrink: 0;
}

.settings-title {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: var(--text);
}

.settings-close {
    width: 30px;
    height: 30px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--muted2);
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
    transition:
        background-color 120ms ease,
        color 120ms ease;
}

@media (hover: hover) {
    .settings-close:hover {
        background: color-mix(in srgb, var(--text) 8%, transparent);
        color: var(--text);
    }
}

.settings-body {
    flex: 1;
    overflow-y: auto;
    padding: 0 32px 24px;
    display: flex;
    flex-direction: column;
}

.settings-body::-webkit-scrollbar {
    width: 8px;
}

.settings-body::-webkit-scrollbar-track {
    background: transparent;
}

.settings-body::-webkit-scrollbar-thumb {
    background: var(--border-hover);
    border-radius: 4px;
}

.settings-section--plain {
    border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
    padding: 18px 0;
}

.settings-section--plain:last-of-type {
    border-bottom: none;
}

.settings-section:not(.settings-section--plain) {
    padding-top: 22px;
}

.settings-section-title {
    margin: 0 0 4px;
    font-size: 13px;
    font-weight: 700;
    color: var(--text);
}

.settings-section-desc {
    margin: 0 0 16px;
    font-size: 12px;
    color: var(--muted);
    line-height: 1.55;
}

.settings-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
}

.settings-row-label {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.settings-row-title {
    font-size: 13px;
    font-weight: 700;
    color: var(--text);
}

.settings-row-label small {
    font-size: 11px;
    color: var(--muted);
    line-height: 1.5;
}

.toggle {
    position: relative;
    display: inline-flex;
    flex-shrink: 0;
    cursor: pointer;
}

.toggle input {
    opacity: 0;
    width: 0;
    height: 0;
    position: absolute;
}

.toggle-box {
    width: 20px;
    height: 20px;
    border-radius: 6px;
    border: 1.5px solid var(--border-hover);
    background: transparent;
    display: flex;
    align-items: center;
    justify-content: center;
    color: transparent;
    transition:
        background 120ms,
        border-color 120ms,
        color 120ms;
}

.toggle input:checked + .toggle-box {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--check-fg);
}

.toggle-check {
    transform: scale(0.6);
    transition: transform 120ms;
}

.toggle input:checked + .toggle-box .toggle-check {
    transform: scale(1);
}

.toggle:has(input:disabled) {
    opacity: 0.45;
    cursor: not-allowed;
}

.toggle.busy:has(input:disabled) {
    opacity: 1;
    cursor: progress;
}

.push-spinner {
    width: 16px;
    height: 16px;
    margin: 2px;
    box-sizing: border-box;
    border: 2px solid var(--border-hover);
    border-top-color: var(--accent);
    border-radius: 50%;
    animation: push-spin 700ms linear infinite;
}

@keyframes push-spin {
    to {
        transform: rotate(360deg);
    }
}

.push-hint {
    margin: 10px 0 0;
    font-size: 11px;
    color: var(--muted);
    line-height: 1.5;
}

.push-options-title {
    margin: 16px 0 0;
    font-size: 12px;
    font-weight: 600;
    color: var(--text);
}

.push-types {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 10px;
}

.settings-section--highlight {
    margin: 0 -12px;
    padding-right: 12px;
    padding-left: 12px;
    border-radius: 10px;
    animation: settings-highlight 1600ms ease-out;
}

@keyframes settings-highlight {
    0%,
    40% {
        background: color-mix(in srgb, var(--accent) 10%, transparent);
    }

    100% {
        background: transparent;
    }
}

.schedule-games {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding-bottom: 12px;
}

.schedule-game {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 34px;
    padding: 5px 12px 5px 6px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--panel);
    cursor: pointer;
    opacity: 0.35;
    filter: grayscale(1);
    transition:
        background-color 120ms ease,
        border-color 120ms ease,
        opacity 120ms ease,
        filter 120ms ease;
}

@media (hover: hover) {
    .schedule-game:hover {
        border-color: var(--gc);
        opacity: 0.55;
    }
}

.schedule-game.active {
    opacity: 1;
    filter: none;
}

@media (hover: hover) {
    .schedule-game.active:hover {
        background: color-mix(in srgb, var(--gc) 12%, var(--panel));
    }
}

.schedule-game:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
}

.schedule-game-icon {
    width: 22px;
    height: 22px;
    border-radius: 5px;
    object-fit: cover;
}

.schedule-game-name {
    color: var(--gc);
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
}

.schedule-game:not(:has(.schedule-game-icon)) {
    padding-left: 12px;
}

.schedule-options-desc {
    margin: 8px 0 12px;
}

.schedule-option {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding-bottom: 12px;
    color: var(--text);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
}

.schedule-option .toggle input:focus-visible + .toggle-box {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
}

.game-groups {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--border);
    border-radius: 10px;
}

.game-group + .game-group {
    border-top: 1px solid var(--border);
}

.account-grid {
    display: flex;
    flex-direction: column;
}

.account-chip-row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 8px 12px;
}

.account-chip-row + .account-chip-row {
    border-top: 1px solid color-mix(in srgb, var(--border) 45%, transparent);
}

.account-game-icon,
.account-game-letter {
    width: 22px;
    height: 22px;
    flex-shrink: 0;
    border-radius: 5px;
}

.account-game-icon {
    object-fit: cover;
}

.account-game-letter {
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border-hover);
    background: var(--panel-hover);
    color: var(--muted2);
    font-size: 10px;
    font-weight: 700;
}

.account-chip-label {
    font-size: 13px;
    font-weight: 600;
    color: var(--text);
}

.account-chip-server {
    padding: 1px 6px;
    border: 1px solid var(--border-hover);
    border-radius: 6px;
    color: var(--muted2);
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 600;
}

.chip-toggles {
    margin-left: auto;
    display: flex;
    gap: 4px;
}

.text-toggle {
    padding: 3px 9px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--muted);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    transition:
        background-color 120ms ease,
        color 120ms ease;
}

.text-toggle.active {
    background: color-mix(in srgb, var(--accent) 18%, transparent);
    color: var(--text);
}

@media (hover: hover) {
    .text-toggle:not(:disabled):hover {
        background: color-mix(in srgb, var(--text) 6%, transparent);
        color: var(--text);
    }

    .text-toggle.active:not(:disabled):hover {
        background: color-mix(in srgb, var(--accent) 24%, transparent);
    }
}

.text-toggle:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.sub-slot {
    display: flex;
}

.sub-slot.wide {
    width: 125px;
}

.sub-pill {
    display: inline-flex;
    align-items: stretch;
    border: 1px solid transparent;
    border-radius: 999px;
    overflow: hidden;
    transition:
        background-color 120ms ease,
        border-color 120ms ease;
}

.sub-pill .text-toggle {
    white-space: nowrap;
}

.sub-pill.split {
    border-color: var(--border-hover);
}

.sub-pill.split .text-toggle {
    padding: 2px 8px 2px 9px;
    border-radius: 0;
}

.sub-pill.split.active {
    border-color: color-mix(in srgb, var(--accent) 34%, transparent);
    background: color-mix(in srgb, var(--accent) 18%, transparent);
}

@media (hover: hover) {
    .sub-pill.split .text-toggle.active:not(:hover) {
        background: transparent;
    }
}

@media (hover: none) {
    .sub-pill.split .text-toggle.active {
        background: transparent;
    }
}

.sub-pill.split.editing {
    border-color: var(--accent);
}

.sub-days {
    display: inline-flex;
    align-items: center;
    padding: 2px 9px 2px 8px;
    border: 0;
    border-left: 1px solid var(--border-hover);
    background: transparent;
    color: var(--muted2);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    line-height: 1.3;
}

.sub-pill.active .sub-days {
    border-left-color: color-mix(in srgb, var(--accent) 26%, transparent);
    color: var(--text);
}

.sub-days-value {
    cursor: pointer;
    transition:
        background-color 120ms ease,
        color 120ms ease;
}

@media (hover: hover) {
    .sub-days-value:hover {
        background: color-mix(in srgb, var(--text) 6%, transparent);
        color: var(--text);
    }
}

.sub-pill .sub-days-value.urgent {
    color: var(--urgent);
    font-weight: 700;
}

.sub-pill button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
}

.sub-days-input {
    width: 3ch;
    padding: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--text);
    font: inherit;
    appearance: textfield;
}

.sub-days-input::-webkit-inner-spin-button,
.sub-days-input::-webkit-outer-spin-button {
    margin: 0;
    appearance: none;
}

@media (--mobile) {
    .account-chip-row {
        flex-wrap: wrap;
        row-gap: 6px;
    }

    .chip-toggles {
        flex-basis: 100%;
        margin-left: 0;
    }

    .text-toggle {
        white-space: nowrap;
    }
}

.settings-footer {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 16px;
    padding: 12px 32px 24px;
    flex-shrink: 0;
}

.cancel-btn {
    padding: 8px 4px;
    border: 0;
    background: transparent;
    color: var(--muted2);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: color 120ms ease;
}

@media (hover: hover) {
    .cancel-btn:hover {
        color: var(--text);
    }
}

.apply-btn {
    padding: 9px 22px;
    border: 0;
    border-radius: 999px;
    background: var(--accent);
    color: var(--check-fg);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    transition: background-color 120ms ease;
}

@media (hover: hover) {
    .apply-btn:hover {
        background: var(--accent-hover);
    }
}

.delete-cache-btn,
.backup-btn {
    padding: 6px 14px;
    border: 0;
    border-radius: 999px;
    background: color-mix(in srgb, var(--text) 7%, transparent);
    color: var(--muted2);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    transition:
        background-color 120ms ease,
        color 120ms ease;
}

.delete-cache-btn {
    flex-shrink: 0;
}

@media (hover: hover) {
    .delete-cache-btn:hover {
        background: color-mix(in srgb, var(--urgent) 14%, transparent);
        color: var(--urgent);
    }
}

.backup-actions {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
}

@media (hover: hover) {
    .backup-btn:hover {
        background: color-mix(in srgb, var(--text) 12%, transparent);
        color: var(--text);
    }
}

.confirm-enter-active,
.confirm-leave-active {
    transition: opacity 120ms;
}

.confirm-enter-from,
.confirm-leave-to {
    opacity: 0;
}

.radio-group {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 12px;
}

.radio-group label {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    font-size: 12px;
    color: var(--text);
    line-height: 1.5;
    cursor: pointer;
}

.radio-group input {
    flex-shrink: 0;
    margin-top: 2px;
    accent-color: var(--accent);
}
</style>

<template>
    <div id="app" :class="settings.theme">
        <NotificationCenter />
        <AppSettings />
        <ConfirmDialogue />
        <ReportDialog />
        <UpdatePill v-if="desktop" />
        <div v-if="desktop" class="title-bar">
            <img :src="appIcon" alt="" class="title-bar-icon" />
            <span>Gacha Manager</span>
        </div>
        <div class="app-bar">
            <div v-if="currentView === 'setup'" class="app-bar-logo">Setup</div>
            <div v-else class="view-toggle">
                <button
                    v-for="view in VIEWS"
                    :key="view.id"
                    class="view-btn"
                    :class="{ active: currentView === view.id }"
                    @click="currentView = view.id"
                >
                    <span>{{ view.label }}</span>
                </button>
            </div>

            <div class="app-bar-right">
                <div class="theme-group">
                    <span class="app-bar-label">Theme</span>
                    <div ref="themePicker" class="theme-picker">
                        <button
                            class="theme-btn theme-picker-toggle"
                            :aria-expanded="themeMenuOpen"
                            :aria-label="`Theme: ${currentTheme.name}`"
                            @click="themeMenuOpen = !themeMenuOpen"
                        >
                            <span class="theme-swatch" :class="currentTheme.id || 'default'"></span>
                            <span class="theme-picker-name">{{ currentTheme.name }}</span>
                            <span class="theme-picker-caret">▾</span>
                        </button>
                        <Transition name="theme-menu">
                            <div v-if="themeMenuOpen" class="theme-menu">
                                <button
                                    v-for="theme in THEMES"
                                    :key="theme.id"
                                    class="theme-btn"
                                    :class="{ active: settings.theme === theme.id }"
                                    @click="selectTheme(theme.id)"
                                >
                                    <span class="theme-swatch" :class="theme.id || 'default'"></span>
                                    <span>{{ theme.name }}</span>
                                </button>
                            </div>
                        </Transition>
                    </div>
                </div>
                <button
                    v-if="desktop"
                    class="settings-btn"
                    title="Closes the window to save memory. The app keeps running in the tray."
                    @click="desktop.hideToTray()"
                >
                    <span>Background</span>
                    <span>▾</span>
                </button>
                <button class="settings-btn" aria-label="Settings" @click="showSettings = !showSettings">
                    <span>⚙</span>
                    <span class="settings-btn-label">Settings</span>
                </button>
            </div>
        </div>
        <div v-if="startupError" class="startup-error">
            <p class="startup-error-title">Gacha Manager couldn't start</p>
            <p class="startup-error-detail">{{ startupError }}</p>
            <button class="settings-btn" @click="reloadPage">Try again</button>
        </div>
        <SetupView v-else-if="currentView === 'setup'" @done="onSetupDone" />
        <TasksView v-else-if="currentView === 'tasks'" />
        <ScheduleView v-else-if="currentView === 'schedule'" />
        <PullsView v-else-if="currentView === 'pulls'" />
        <AppFooter v-if="!['tasks', 'pulls'].includes(currentView)" />
    </div>
</template>

<script setup>
import { watch, ref, computed, onMounted, onUnmounted } from 'vue';
import platform from '#platform';

import.meta.glob('./styles/themes/*.css', { eager: true });
import SetupView from './views/SetupView.vue';
import TasksView from './views/TasksView.vue';
import ScheduleView from './views/ScheduleView.vue';
import PullsView from './views/PullsView.vue';
import AppFooter from './components/AppFooter.vue';
import NotificationCenter from './components/NotificationCenter.vue';
import ConfirmDialogue from './components/ConfirmDialogue.vue';
import ReportDialog from './components/ReportDialog.vue';
import AppSettings from './components/AppSettings.vue';
import { useNotification } from './composables/useNotification.js';
import { useSettings } from './composables/useSettings.js';
import { useAccounts } from './composables/useAccounts.js';
import { THEMES } from './themes.js';
import appIcon from '../assets/icon.png';
import UpdatePill from './components/UpdatePill.vue';

const { createNotification, setTheme } = useNotification();
const { settings, settingsReady, showSettings, saveSettings } = useSettings();

const VIEWS = [
    { id: 'tasks', label: 'Tasks' },
    { id: 'pulls', label: 'Pulls' },
    { id: 'schedule', label: 'Schedule' },
];

const isView = (id) => VIEWS.some((view) => view.id === id);
const { gamesWithAccounts, loadGameData, loadAccounts, reloadAccountsAndSettings, syncMonthlySubs } = useAccounts();

const desktop = platform.desktop;
const currentView = ref(null);
const themeMenuOpen = ref(false);
const themePicker = ref(null);
const startupError = ref(null);
let minuteTickTimer = null;
let stopAccountsChangeListener = null;
let stopGameDataListener = null;

const selectTheme = (themeId) => {
    themeMenuOpen.value = false;
    settings.value.theme = themeId;
    saveSettings(true);
};

const currentTheme = computed(() => THEMES.find((theme) => theme.id === settings.value.theme) ?? THEMES[0]);

const closeThemeMenuOnOutsideClick = (event) => {
    if (themePicker.value && !themePicker.value.contains(event.target)) themeMenuOpen.value = false;
};

const closeThemeMenuOnEscape = (event) => {
    if (event.key === 'Escape') themeMenuOpen.value = false;
};

const onSetupDone = () => {
    currentView.value = 'tasks';
};

const scheduleMinuteTick = () => {
    const now = new Date();
    const msUntilNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds();

    minuteTickTimer = setTimeout(async () => {
        try {
            await syncMonthlySubs();
        } catch (err) {
            console.error('Minute tick failed:', err);
        }
        scheduleMinuteTick();
    }, msUntilNextMinute);
};

const onAccountsChangedExternally = async (reason) => {
    if (reason === 'dailiesCompleted') createNotification('success', 'Daily completed!', 1000);

    try {
        await reloadAccountsAndSettings();
    } catch (err) {
        console.error('Reloading accounts failed:', err);
    }
};

const onGameDataUpdated = async () => {
    try {
        await loadGameData();
        await loadAccounts();
    } catch (err) {
        console.error('Game data update failed:', err);
    }
};

const reloadPage = () => window.location.reload();

watch(currentView, (view) => {
    window.scrollTo({ top: 0 });

    if (!isView(view) || settings.value.lastView === view) return;

    settings.value.lastView = view;
    saveSettings(true);
});

watch(
    () => settings.value.theme,
    (theme, previousTheme) => {
        setTheme(theme);

        if (previousTheme) {
            document.documentElement.classList.remove(previousTheme);
        }

        if (theme) {
            document.documentElement.classList.add(theme);
        }

        if (!desktop) return;

        const style = getComputedStyle(document.documentElement);
        desktop.setTitleBarColors({
            color: style.getPropertyValue('--titlebar-bg').trim(),
            symbolColor: style.getPropertyValue('--titlebar-symbol').trim(),
        });
    },
    { immediate: true },
);

onMounted(async () => {
    document.addEventListener('mousedown', closeThemeMenuOnOutsideClick);
    document.addEventListener('keydown', closeThemeMenuOnEscape);
    stopGameDataListener = platform.gameData.onUpdated(onGameDataUpdated);

    try {
        await loadGameData();
        await loadAccounts();
        await settingsReady;
    } catch (err) {
        console.error('Startup failed:', err);
        startupError.value = err.message;
        return;
    }

    const lastView = isView(settings.value.lastView) ? settings.value.lastView : 'tasks';
    currentView.value = gamesWithAccounts.value.length > 0 ? lastView : 'setup';
    scheduleMinuteTick();

    stopAccountsChangeListener = platform.accounts.onExternalChange(onAccountsChangedExternally);
});

onUnmounted(() => {
    document.removeEventListener('mousedown', closeThemeMenuOnOutsideClick);
    document.removeEventListener('keydown', closeThemeMenuOnEscape);
    clearTimeout(minuteTickTimer);
    if (settings.value.theme) document.documentElement.classList.remove(settings.value.theme);
    if (stopAccountsChangeListener) stopAccountsChangeListener();
    if (stopGameDataListener) stopGameDataListener();
});
</script>

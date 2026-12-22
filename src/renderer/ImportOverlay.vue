<template>
    <div class="import-overlay" :class="[settings.theme, `tone-${state.tone}`]">
        <div class="overlay-body">
            <img v-if="sticker" :src="sticker" class="overlay-sticker" alt="" />
            <div class="overlay-text">
                <p class="overlay-message" aria-live="polite">{{ state.text }}</p>
                <p v-if="state.banner" class="overlay-meta">
                    {{ state.banner }} · <span class="overlay-number">{{ state.saved }}/{{ state.total }}</span> pages ·
                    <span class="overlay-number">{{ state.pulls }}</span> pulls
                </p>
            </div>
        </div>

        <div class="overlay-footer">
            <span class="overlay-meta">
                <span class="overlay-number">{{ state.ready ?? 0 }}</span>
                {{ state.ready === 1 ? 'banner' : 'banners' }} ready
            </span>
            <div class="overlay-actions">
                <button class="overlay-btn" type="button" @click="act('cancel')">Cancel</button>
                <button class="overlay-btn primary" type="button" :disabled="!state.ready" @click="act('finish')">
                    Finish
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import platform from '#platform';
import { useSettings } from './composables/useSettings.js';
import { themeAsset } from './themes.js';

import.meta.glob('./styles/themes/*.css', { eager: true });

const { settings } = useSettings();

const state = ref({ tone: 'wait', text: 'Starting…', ready: 0 });

const sticker = computed(() => themeAsset(settings.value.theme, 'loading'));

let stopListening = null;

const act = async (action) => {
    try {
        await platform.pulls.importOverlayAction(action);
    } catch (err) {
        console.error('Import overlay action failed:', err);
    }
};

onMounted(async () => {
    stopListening = platform.pulls.onImportOverlayState((next) => {
        state.value = next;
    });

    try {
        const current = await platform.pulls.importOverlayAction('ready');

        if (current) state.value = current;
    } catch (err) {
        console.error('Import overlay failed to load:', err);
    }
});

onUnmounted(() => stopListening?.());
</script>

<style scoped>
.import-overlay {
    --tone: var(--muted);

    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 8px;
    height: 100vh;
    padding: 12px 14px 12px 16px;
    border: 1px solid var(--border);
    border-left: 4px solid var(--tone);
    background: var(--bg);
    color: var(--text);
    user-select: none;
    -webkit-app-region: drag;
}

.import-overlay.tone-ok,
.import-overlay.tone-done {
    --tone: var(--done);
}

.import-overlay.tone-act {
    --tone: var(--accent);
}

.import-overlay.tone-warn {
    --tone: var(--danger);
}

.overlay-body {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    min-height: 0;
}

.overlay-sticker {
    flex-shrink: 0;
    width: 44px;
    height: 44px;
    object-fit: contain;
    animation: overlay-sticker-pulse 2000ms ease-in-out infinite;
}

@keyframes overlay-sticker-pulse {
    0%,
    100% {
        opacity: 0.8;
        transform: scale(0.98);
    }

    50% {
        opacity: 1;
        transform: scale(1);
    }
}

.overlay-text {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
}

.overlay-message {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    line-height: 1.3;
}

.overlay-meta {
    margin: 0;
    overflow: hidden;
    color: var(--muted);
    font-size: 11px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.overlay-number {
    color: var(--text);
    font-family: var(--font-mono);
    font-size: 12px;
}

.overlay-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
}

.overlay-actions {
    display: flex;
    gap: 6px;
    -webkit-app-region: no-drag;
}

.overlay-btn {
    min-height: 29px;
    padding: 0 12px;
    border: 1px solid var(--border-hover);
    border-radius: 6px;
    background: var(--panel);
    color: var(--muted2);
    font: inherit;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    transition:
        background-color 120ms ease,
        border-color 120ms ease,
        color 120ms ease;
}

.overlay-btn.primary {
    color: var(--text);
}

.overlay-btn:disabled {
    cursor: default;
    opacity: 0.45;
}

@media (hover: hover) {
    .overlay-btn:hover:not(:disabled) {
        background: var(--panel-hover);
        border-color: var(--accent);
    }
}

.overlay-btn:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
}

@media (prefers-reduced-motion: reduce) {
    .overlay-sticker {
        animation: none;
    }
}
</style>

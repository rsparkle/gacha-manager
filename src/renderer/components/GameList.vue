<template>
    <div class="sidebar" :class="{ 'sidebar--compact': isMobile || rail, 'sidebar--rail': rail }">
        <p class="sidebar-title">Games</p>
        <div v-if="$slots.header" class="game-list-header">
            <slot name="header" />
        </div>
        <TransitionGroup ref="listEl" tag="div" name="game-list" class="game-list">
            <div
                v-for="gameGroup in shownGames"
                :key="gameGroup.name"
                :ref="(el) => setItemEl(gameGroup.name, el)"
                class="game-item"
                :class="{ active: gameKey === gameGroup.name, dragging: drag?.key === gameGroup.name }"
                :title="gameLabel(gameGroup)"
                @click="onClick(gameGroup)"
                @pointerdown="onPointerDown($event, gameGroup)"
                @contextmenu="onContextMenu"
            >
                <div class="game-name-row">
                    <span
                        v-if="gameGroup.custom"
                        class="game-item-icon game-item-abbr"
                        :style="{ '--game-color': gameGroup.color }"
                        aria-hidden="true"
                    >
                        {{ customGameAbbr(gameGroup.displayName) }}
                    </span>
                    <img
                        v-else
                        class="game-item-icon"
                        :src="icons[gameGroup.name]"
                        :alt="gameGroup.name"
                        draggable="false"
                    />
                    <p class="game-name">{{ gameLabel(gameGroup) }}</p>
                </div>
                <slot name="badge" :game="gameGroup" />
            </div>
        </TransitionGroup>

        <slot name="footer" />

        <button
            v-if="!isNarrow"
            class="sidebar-toggle"
            :aria-label="rail ? 'Expand sidebar' : 'Collapse sidebar'"
            :aria-expanded="!rail"
            :title="rail ? 'Expand sidebar' : 'Collapse sidebar'"
            @click="toggleRail"
        >
            <span class="sidebar-toggle-pill" aria-hidden="true">
                <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                >
                    <path :d="rail ? 'M9 6l6 6l-6 6' : 'M15 6l-6 6l6 6'" />
                </svg>
            </span>
        </button>
    </div>
</template>

<script>
import { ref } from 'vue';

const icons = ref({});
</script>

<script setup>
import { computed, watch } from 'vue';
import '../styles/game-list.css';
import { customGameAbbr, gameLabel } from '../../shared/format.js';
import { gameIconUrl, iconsVersion } from '../lib/iconUrls.js';
import { useAccounts } from '../composables/useAccounts.js';
import { useDragReorder } from '../composables/useDragReorder.js';
import { useIsMobile } from '../composables/useIsMobile.js';
import { useSettings } from '../composables/useSettings.js';

const props = defineProps({
    games: { type: Array, required: true },
    gameKey: { type: String, default: null },
});

const emit = defineEmits(['select']);

const { isMobile, isNarrow } = useIsMobile();
const { settings, saveSettings } = useSettings();
const { moveGame } = useAccounts();

const {
    listEl,
    drag,
    shownItems: shownGames,
    setItemEl,
    onPointerDown,
    onContextMenu,
    consumeClick,
} = useDragReorder({
    items: () => props.games,
    keyOf: (game) => game.name,
    horizontal: isMobile,
    onMove: moveGame,
});

function onClick(game) {
    if (!consumeClick()) emit('select', game);
}

const rail = computed(() => !isMobile.value && (isNarrow.value || Boolean(settings.value.sidebarCollapsed)));

const toggleRail = () => {
    settings.value.sidebarCollapsed = !settings.value.sidebarCollapsed;
    saveSettings(true);
};

watch(
    [() => props.games.map((g) => g.name).join('|'), iconsVersion],
    ([, version], previous) =>
        Promise.all(
            props.games
                .filter((g) => !g.custom && (version !== previous?.[1] || !icons.value[g.name]))
                .map(async (g) => {
                    icons.value[g.name] = await gameIconUrl(g.name);
                }),
        ),
    { immediate: true },
);
</script>

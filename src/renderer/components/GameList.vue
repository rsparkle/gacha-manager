<template>
    <div class="sidebar">
        <p class="sidebar-title">Game List</p>
        <div v-if="$slots.header" class="game-list-header">
            <slot name="header" />
        </div>
        <div class="game-list">
            <div
                v-for="gameGroup in games"
                :key="gameGroup.name"
                class="game-item"
                :class="{ active: gameKey === gameGroup.name }"
                :title="gameLabel(gameGroup)"
                @click="emit('select', gameGroup)"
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
                    <img v-else class="game-item-icon" :src="icons[gameGroup.name]" :alt="gameGroup.name" />
                    <p class="game-name">{{ gameLabel(gameGroup) }}</p>
                </div>
                <slot name="badge" :game="gameGroup" />
            </div>
        </div>

        <slot name="footer" />
    </div>
</template>

<script>
import { ref } from 'vue';

const icons = ref({});
</script>

<script setup>
import { watch } from 'vue';
import '../styles/game-list.css';
import { customGameAbbr, gameLabel } from '../../shared/format.js';
import { gameIconUrl, iconsVersion } from '../lib/iconUrls.js';

const props = defineProps({
    games: { type: Array, required: true },
    gameKey: { type: String, default: null },
});

const emit = defineEmits(['select']);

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

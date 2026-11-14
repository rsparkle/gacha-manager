<template>
    <div class="sidebar">
        <p class="sidebar-title">Game List</p>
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
import platform from '#platform';
import '../styles/game-list.css';
import { customGameAbbr, gameLabel, slugify } from '../../shared/format.js';

const props = defineProps({
    games: { type: Array, required: true },
    gameKey: { type: String, default: null },
});

const emit = defineEmits(['select']);

watch(
    () => props.games.map((g) => g.name).join('|'),
    () =>
        Promise.all(
            props.games
                .filter((g) => !g.custom && !icons.value[g.name])
                .map(async (g) => {
                    icons.value[g.name] = await platform.images.getUrl(`games/${slugify(g.name)}_icon.webp`);
                }),
        ),
    { immediate: true },
);
</script>
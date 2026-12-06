<template>
    <div class="game-empty">
        <div class="game-empty-inner">
            <p>{{ message }}</p>
            <div class="game-empty-games">
                <button v-for="game in games" :key="game.name" class="game-empty-btn" @click="emit('pick', game)">
                    <img v-if="icons[game.name]" class="game-empty-icon" :src="icons[game.name]" alt="" />
                    {{ gameLabel(game) }}
                </button>
                <slot />
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, watch } from 'vue';
import { gameLabel } from '../../shared/format.js';
import { gameIconUrl, iconsVersion } from '../lib/iconUrls.js';

const props = defineProps({
    games: { type: Array, required: true },
    message: { type: String, required: true },
});

const emit = defineEmits(['pick']);

const icons = ref({});

watch(
    [() => props.games.map((g) => g.name).join('|'), iconsVersion],
    () =>
        Promise.all(
            props.games
                .filter((g) => !g.custom)
                .map(async (g) => {
                    icons.value[g.name] = await gameIconUrl(g.name);
                }),
        ),
    { immediate: true },
);
</script>

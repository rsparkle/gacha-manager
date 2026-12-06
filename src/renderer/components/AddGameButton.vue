<template>
    <div ref="anchor" class="add-game-wrapper">
        <Transition name="popover">
            <div v-if="open" class="game-picker" @click="open = false">
                <div v-for="game in games" :key="game.name" class="game-picker-item" @click="emit('pick', game)">
                    {{ gameLabel(game) }}
                </div>
                <slot />
            </div>
        </Transition>
        <button class="add-game" aria-label="Add game" :aria-expanded="open" @click="open = !open">
            <span aria-hidden="true">+</span>
            <span class="add-game-text">Add Game</span>
        </button>
    </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue';
import { gameLabel } from '../../shared/format.js';

defineProps({
    games: { type: Array, required: true },
});

const emit = defineEmits(['pick']);

const open = ref(false);
const anchor = ref(null);

const closeOnOutsideClick = (event) => {
    if (anchor.value && !anchor.value.contains(event.target)) open.value = false;
};

onMounted(() => document.addEventListener('pointerdown', closeOnOutsideClick));
onUnmounted(() => document.removeEventListener('pointerdown', closeOnOutsideClick));
</script>

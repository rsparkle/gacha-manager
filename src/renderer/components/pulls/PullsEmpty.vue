<template>
    <div class="pulls-empty">
        <img v-if="sticker" :src="sticker" class="pulls-empty-sticker" alt="" />
        <p class="pulls-content-empty"><slot /></p>
    </div>
</template>

<script setup>
import { computed } from 'vue';
import { useSettings } from '../../composables/useSettings.js';
import { themeAsset } from '../../themes.js';

const { settings } = useSettings();

const sticker = computed(() => themeAsset(settings.value.theme, 'estimated'));
</script>

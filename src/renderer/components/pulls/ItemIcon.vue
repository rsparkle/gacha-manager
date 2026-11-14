<template>
    <img v-if="url" :src="url" class="item-icon" :alt="alt" loading="lazy" />
    <slot v-else-if="!loading" />
</template>

<script setup>
import { ref, watch } from 'vue';
import platform from '#platform';

const props = defineProps({
    file: { type: String, default: null },
    alt: { type: String, default: '' },
});

const url = ref(null);
const loading = ref(false);

watch(
    () => props.file,
    async (file) => {
        url.value = null;
        loading.value = Boolean(file);

        if (!file) return;

        const resolved = await platform.images.getUrl(file).catch(() => null);

        if (props.file !== file) return;

        url.value = resolved;
        loading.value = false;
    },
    { immediate: true },
);
</script>

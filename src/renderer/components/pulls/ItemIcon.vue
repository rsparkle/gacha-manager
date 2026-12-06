<template>
    <span
        v-if="url && tint"
        class="item-icon item-tint"
        role="img"
        :aria-label="alt"
        :style="{ '--art': `url(&quot;${url}&quot;)` }"
    />
    <img v-else-if="url" :src="url" class="item-icon" :alt="alt" loading="lazy" />
    <slot v-else-if="!loading" />
</template>

<script setup>
import { ref, watch } from 'vue';
import { iconUrl, iconsVersion } from '../../lib/iconUrls.js';

const props = defineProps({
    file: { type: String, default: null },
    alt: { type: String, default: '' },
    tint: { type: Boolean, default: false },
});

const url = ref(null);
const loading = ref(false);

watch(
    [() => props.file, iconsVersion],
    async ([file], previous) => {
        if (file !== previous?.[0]) {
            url.value = null;
            loading.value = Boolean(file);
        }

        if (!file) return;

        const resolved = await iconUrl(file);

        if (props.file !== file) return;

        url.value = resolved;
        loading.value = false;
    },
    { immediate: true },
);
</script>

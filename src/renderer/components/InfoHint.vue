<template>
    <button
        type="button"
        class="hint-badge info-hint"
        :aria-label="label ?? title"
        :title="label ?? title"
        @click="open = true"
    >
        ?
    </button>
    <BaseDialog
        :open="open"
        :title="title"
        :actions="false"
        :class="{ 'info-hint-wide': wide }"
        :style="width ? { width: `min(${width}px, calc(100vw - 32px))` } : undefined"
        @close="open = false"
    >
        <slot />
    </BaseDialog>
</template>

<script setup>
import { ref } from 'vue';
import BaseDialog from './BaseDialog.vue';

defineProps({
    title: { type: String, required: true },
    label: { type: String, default: null },
    wide: { type: Boolean, default: false },
    width: { type: Number, default: null },
});

const open = ref(false);
</script>

<style scoped>
.info-hint {
    padding: 0;
    background: transparent;
    cursor: pointer;
}

.base-dialog.info-hint-wide {
    width: min(600px, calc(100vw - 32px));
}
</style>

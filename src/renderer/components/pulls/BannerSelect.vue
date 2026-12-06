<template>
    <select v-if="banners.length > 1" v-model="selected" class="pulls-select">
        <option v-for="banner in banners" :key="banner.id" :value="banner.id">
            {{ banner.label }}
        </option>
    </select>
    <span v-else class="dash-sub">{{ banners[0].label }}</span>
</template>

<script setup>
defineProps({
    banners: { type: Array, required: true },
});

const selected = defineModel({ type: String, default: null });
</script>

<template>
    <span class="dash-stats">
        <span v-for="stat in stats" :key="stat.label" class="dash-stat">
            <strong class="dash-stat-value">{{ stat.value }}</strong>
            <span class="dash-stat-label">{{ stat.label }}</span>
        </span>
    </span>
</template>

<script setup>
defineProps({
    stats: { type: Array, required: true },
});
</script>

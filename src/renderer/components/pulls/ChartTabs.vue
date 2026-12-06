<template>
    <div class="chart-tabs" role="tablist">
        <button
            v-for="tab in tabs"
            :key="tab.id"
            class="chart-tab"
            :class="{ active: tab.id === active }"
            role="tab"
            :aria-selected="tab.id === active"
            @click="emit('select', tab.id)"
        >
            {{ tab.label }}
        </button>
    </div>
</template>

<script setup>
defineProps({
    tabs: { type: Array, required: true },
    active: { type: String, required: true },
});

const emit = defineEmits(['select']);
</script>

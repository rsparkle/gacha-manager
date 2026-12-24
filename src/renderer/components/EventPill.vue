<template>
    <component
        :is="as"
        :type="as === 'button' ? 'button' : undefined"
        class="event"
        :class="{ estimated: !event.confirmed, 'event--iconless': !showIcon }"
        :style="{ '--gc': event.color }"
    >
        <template v-if="showIcon">
            <img v-if="icon" :src="icon" alt="" class="event-icon" />
            <span v-else class="event-icon event-icon--abbr">{{ abbr }}</span>
        </template>
        <span class="event-short-label">{{ label ?? event.title }}</span>
    </component>
</template>

<script setup>
defineProps({
    event: { type: Object, required: true },
    label: { type: String, default: null },
    icon: { type: String, default: null },
    abbr: { type: String, default: '' },
    showIcon: { type: Boolean, default: true },
    as: { type: String, default: 'button' },
});
</script>

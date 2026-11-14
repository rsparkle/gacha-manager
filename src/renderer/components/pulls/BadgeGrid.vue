<template>
    <ul class="badge-grid">
        <li
            v-for="badge in sorted"
            :key="badge.id"
            class="badge"
            :class="[{ earned: badge.earned }, badge.rarity && `rarity-${badge.rarity}`]"
            :title="badge.earned && badge.next ? `${badge.detail}\nNext: ${badge.next}` : badge.detail"
        >
            <span v-if="badge.rarity" class="badge-stars">
                <span
                    v-for="n in badge.rarity"
                    :key="n"
                    :style="{ '--a': `${(n - 1 - (badge.rarity - 1) / 2) * 20}deg` }"
                    >★</span
                >
            </span>
            <span class="badge-token">{{ badge.token }}</span>
            <span class="badge-text">
                <strong class="badge-title">{{ badge.title }}</strong>
                <span class="badge-detail">{{ badge.detail }}</span>
            </span>
        </li>
    </ul>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
    badges: { type: Array, required: true },
});

const sorted = computed(() => [...props.badges].sort((a, b) => b.rarity - a.rarity));
</script>

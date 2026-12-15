<template>
    <div class="banner-nav">
        <div
            ref="el"
            class="banner-nav-list"
            :class="fadeClass"
            role="group"
            aria-label="Banners"
            @scroll="onScroll"
            @wheel="onWheel"
        >
            <template v-if="showAll">
                <button class="banner-tab" :class="{ active: allOn }" :aria-pressed="allOn" @click="emit('all')">
                    All
                </button>
                <span class="banner-nav-divider" aria-hidden="true" />
            </template>
            <button
                v-for="banner in banners"
                :key="banner.id"
                class="banner-tab"
                :class="{ active: isOn(banner) }"
                :aria-pressed="isOn(banner)"
                @click="emit('toggle', banner.id)"
            >
                <svg
                    v-if="isOn(banner)"
                    class="banner-tab-mark"
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="3"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <polyline points="20 6 9 17 4 12" />
                </svg>
                <span v-else class="banner-tab-mark banner-tab-ring" aria-hidden="true" />
                {{ banner.label }}
                <span v-if="hasPity(banner)" class="banner-tab-pity"
                    >{{ banner.current }} / {{ banner.rule.hard }}</span
                >
            </button>
        </div>

        <div class="view-switch" role="tablist" aria-label="View">
            <button
                v-for="view in views"
                :key="view.id"
                class="view-switch-btn"
                :class="{ active: panel === view.id }"
                role="tab"
                :aria-selected="panel === view.id"
                @click="emit('panel', view.id)"
            >
                {{ view.label }}
            </button>
        </div>
    </div>
</template>

<script setup>
import { computed } from 'vue';
import { useScrollFade } from '../../composables/useScrollFade.js';

const props = defineProps({
    banners: { type: Array, required: true },
    activeIds: { type: Array, required: true },
    panel: { type: String, default: 'stats' },
    canCompare: { type: Boolean, default: false },
});

const emit = defineEmits(['toggle', 'all', 'panel']);

const { el, fadeClass, onScroll, onWheel } = useScrollFade();

const showAll = computed(() => props.banners.length > 1);
const allOn = computed(() => props.activeIds.length === props.banners.length);

const isOn = (banner) => props.activeIds.includes(banner.id) && !(showAll.value && allOn.value);

const hasPity = (banner) => Boolean(banner.rule?.hard) && !banner.oneTime;

const views = computed(() =>
    [
        { id: 'stats', label: 'Stats' },
        { id: 'history', label: 'History' },
        props.canCompare && { id: 'compare', label: 'Compare' },
        { id: 'share', label: 'Share' },
    ].filter(Boolean),
);
</script>

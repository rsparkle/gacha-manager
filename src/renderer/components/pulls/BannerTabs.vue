<template>
    <div class="banner-nav">
        <div class="banner-nav-list">
            <button
                v-for="banner in banners"
                :key="banner.id"
                class="banner-tab"
                :class="{ active: activeIds.includes(banner.id) }"
                :aria-pressed="activeIds.includes(banner.id)"
                @click="emit('toggle', banner.id)"
                @mouseenter="show(banner, $event)"
                @mouseleave="hide"
                @focus="show(banner, $event)"
                @blur="hide"
            >
                {{ banner.label }}
                <span v-if="hasPity(banner)" class="banner-tab-pity"
                    >{{ banner.current }} / {{ banner.rule.hard }}</span
                >
            </button>
        </div>

        <div class="banner-nav-actions">
            <button class="banner-tab" :class="{ active: panel === 'history' }" @click="emit('panel', 'history')">
                History
            </button>
            <button class="banner-tab" :class="{ active: panel === 'share' }" @click="emit('panel', 'share')">
                Share
            </button>
        </div>

        <Teleport to="body">
            <div v-if="hovered" class="odds-popover" :style="hovered.style" role="tooltip">
                <div class="odds-popover-row">
                    <span>Next ten-pull</span>
                    <strong class="is-gold">{{ formatChance(hovered.odds.nextTen) }}</strong>
                </div>
                <div v-if="hovered.odds.beforeSoft !== null" class="odds-popover-row">
                    <span>Before soft pity ({{ hovered.odds.softIn - 1 }} pulls)</span>
                    <strong class="is-gold">{{ formatChance(hovered.odds.beforeSoft) }}</strong>
                </div>
                <div v-else-if="hovered.odds.softIn !== null" class="odds-popover-row">
                    <span>Soft pity</span>
                    <strong class="is-gold">Active</strong>
                </div>
                <div class="odds-popover-row">
                    <span>Worst case</span>
                    <strong>{{ worstCaseText(hovered.odds, currency) }}</strong>
                </div>
                <div v-if="hovered.banner.guaranteed" class="odds-popover-row">
                    <span>Next {{ topName }}</span>
                    <strong class="is-gold">Guaranteed</strong>
                </div>
            </div>
        </Teleport>
    </div>
</template>

<script setup>
import { ref } from 'vue';
import { bannerOdds, formatChance, worstCaseText } from '../../../shared/pulls/odds.js';

const props = defineProps({
    banners: { type: Array, required: true },
    activeIds: { type: Array, required: true },
    panel: { type: String, default: 'stats' },
    perPull: { type: Number, default: null },
    currency: { type: String, default: '' },
    topName: { type: String, default: '5★' },
});

const emit = defineEmits(['toggle', 'panel']);

const hovered = ref(null);

const hasPity = (banner) => Boolean(banner.rule?.hard) && !banner.oneTime;

const show = (banner, event) => {
    if (!hasPity(banner)) return;

    const rect = event.currentTarget.getBoundingClientRect();

    hovered.value = {
        banner,
        odds: bannerOdds(banner.rule, banner.current, props.perPull),
        style: { top: `${rect.bottom + 8}px`, left: `${rect.left}px` },
    };
};

const hide = () => {
    hovered.value = null;
};
</script>

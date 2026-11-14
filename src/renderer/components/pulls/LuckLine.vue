<template>
    <div class="luck-line-wrap">
        <div class="chart-modes">
            <button
                class="chart-mode"
                :class="{ active: mode === 'fit' }"
                title="Fit to width"
                aria-label="Fit to width"
                @click="mode = 'fit'"
            >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M2 3v10M14 3v10M5 8h6M7 6 5 8l2 2M9 6l2 2-2 2" />
                </svg>
            </button>
            <button
                class="chart-mode"
                :class="{ active: mode === 'scroll' }"
                title="Scroll"
                aria-label="Scroll"
                @click="mode = 'scroll'"
            >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M1.5 6h13M4 3.5 1.5 6 4 8.5M12 3.5 14.5 6 12 8.5M3 12.5h10" />
                </svg>
            </button>
        </div>

        <div ref="scroller" class="luck-line-scroller" :class="{ scrolls: mode === 'scroll' }">
            <div class="luck-line" :class="{ dense }" :style="lineStyle">
                <svg class="chart-svg" :viewBox="`0 0 100 ${HEIGHT}`" preserveAspectRatio="none" aria-hidden="true">
                    <line class="luck-line-average" x1="0" x2="100" :y1="y(0)" :y2="y(0)" />
                    <path class="chart-line" :d="path" />
                </svg>

                <span class="luck-line-label" :style="{ top: `${y(0) - 16}px` }">average</span>

                <PullMedal
                    v-for="point in placed"
                    :key="point.pull.id"
                    class="luck-line-medal"
                    :pull="point.pull"
                    :icon-for="iconFor"
                    :size="dense ? 12 : 22"
                    :style="{ left: `${point.x}%`, top: `${point.y}px` }"
                />
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import PullMedal from './PullMedal.vue';
import { linePath } from '../../lib/chartPath.js';

const props = defineProps({
    points: { type: Array, required: true },
    iconFor: { type: Function, default: () => null },
});

const TOP = 22;
const PLOT = 170;
const HEIGHT = TOP + PLOT + 22;
const STEP = 28;

const mode = ref('fit');
const scroller = ref(null);

const dense = computed(() => mode.value === 'fit' && props.points.length > 40);

const lineStyle = computed(() => ({
    height: `${HEIGHT}px`,
    width: mode.value === 'scroll' ? `max(100%, ${(props.points.length + 1) * STEP}px)` : null,
}));

const bounds = computed(() => {
    const values = [0, ...props.points.map((point) => point.value)];
    const low = Math.min(...values);
    const high = Math.max(...values);
    const pad = Math.max(high - low, 20) * 0.08;

    return { low: low - pad, high: high + pad };
});

const y = (value) => TOP + ((bounds.value.high - value) / (bounds.value.high - bounds.value.low)) * PLOT;

const x = (i) => 2 + (i * 96) / Math.max(1, props.points.length);

const placed = computed(() => props.points.map((point, i) => ({ ...point, x: x(i + 1), y: y(point.value) })));

const path = computed(() => linePath([[x(0), y(0)], ...placed.value.map((point) => [point.x, point.y])]));

watch(
    [() => props.points, mode],
    async () => {
        await nextTick();

        if (scroller.value) scroller.value.scrollLeft = scroller.value.scrollWidth;
    },
    { flush: 'post' },
);
</script>

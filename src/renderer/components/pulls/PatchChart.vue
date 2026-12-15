<template>
    <div class="patch-chart" :style="{ height: `${layout.height}px` }">
        <svg class="chart-svg" :viewBox="`0 0 100 ${layout.height}`" preserveAspectRatio="none" aria-hidden="true">
            <line class="chart-axis" x1="0" x2="100" :y1="layout.bottom" :y2="layout.bottom" />
        </svg>

        <button
            v-for="point in points"
            :key="`hit-${point.index}`"
            class="patch-chart-column"
            :class="{ active: highlight === point.index }"
            :style="{ left: `${point.x - columns.width / 2}%`, width: `${columns.width}%` }"
            :title="titleOf(point)"
            @mouseenter="emit('hover', point.index)"
            @mouseleave="emit('hover', null)"
            @focus="emit('hover', point.index)"
            @blur="emit('hover', null)"
            @click="emit('select', point.index)"
        />

        <template v-for="(point, i) in points" :key="point.index">
            <span
                class="patch-bar"
                :class="{ active: highlight === point.index }"
                :style="{
                    left: `${point.x - barWidth / 2}%`,
                    width: `${barWidth}%`,
                    top: `${point.y}px`,
                    height: `${layout.bottom - point.y}px`,
                    '--d': point.delay,
                }"
            />
            <span
                v-if="point.count && (!isMobile || highlight === point.index)"
                class="patch-chart-count chart-pop"
                :style="pos(point, point.y - 6)"
            >
                {{ point.count }}
            </span>
            <span v-if="columns.showLabel(i)" class="patch-chart-label" :style="pos(point, layout.bottom + 10)">
                {{ point.label }}
            </span>
        </template>
    </div>
</template>

<script setup>
import { computed } from 'vue';
import { columnLayout } from '../../lib/chartScale.js';
import { useIsMobile } from '../../composables/useIsMobile.js';
import { formatPulls, periodRange } from '../../../shared/pulls/format.js';

const props = defineProps({
    series: { type: Array, required: true },
    highlight: { type: Number, default: null },
});

const emit = defineEmits(['hover', 'select']);

const LABEL = 26;
const PLOT = 220;
const AXIS = 30;
const TOP = LABEL + 10;

const layout = { bottom: TOP + PLOT, height: TOP + PLOT + AXIS };

const { isMobile } = useIsMobile();

const columns = computed(() => columnLayout(props.series.length, isMobile.value ? 6 : 16));

const barWidth = computed(() => Math.min(columns.value.width * 0.6, 8));

const points = computed(() => {
    const max = Math.max(1, ...props.series.map((point) => point.count));
    const { bottom } = layout;

    return props.series.map((point, i) => ({
        ...point,
        x: columns.value.x(i),
        y: bottom - (point.count / max) * PLOT,
        delay: columns.value.delay(i),
    }));
});

const titleOf = (point) => {
    const title = `${point.label}: ${formatPulls(point.count)}`;

    return point.start ? `${title}\n${periodRange(point.start, point.end)}` : title;
};

const pos = (point, y) => ({ left: `${point.x}%`, top: `${y}px`, '--d': point.delay });
</script>

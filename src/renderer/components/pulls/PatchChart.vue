<template>
    <div :key="playKey" class="patch-chart" :class="{ dense }" :style="{ height: `${layout.height}px` }">
        <svg
            class="chart-svg chart-reveal"
            :viewBox="`0 0 100 ${layout.height}`"
            preserveAspectRatio="none"
            aria-hidden="true"
        >
            <path class="chart-area" :d="paths.area" />
            <path class="chart-line" :d="paths.line" />
            <line class="chart-axis" x1="0" x2="100" :y1="layout.bottom" :y2="layout.bottom" />
        </svg>

        <button
            v-for="point in points"
            :key="`hit-${point.index}`"
            class="patch-chart-column"
            :class="{ active: highlight === point.index }"
            :style="{ left: `${point.x - columnWidth / 2}%`, width: `${columnWidth}%` }"
            :title="`${point.label}: ${point.count} pulls`"
            @mouseenter="emit('hover', point.index)"
            @mouseleave="emit('hover', null)"
            @focus="emit('hover', point.index)"
            @blur="emit('hover', null)"
            @click="emit('select', point.index)"
        />

        <template v-for="(point, i) in points" :key="point.index">
            <span class="chart-dot chart-pop" :style="pos(point, point.y)" />
            <span v-if="point.count" class="patch-chart-count chart-pop" :style="pos(point, point.y - 8)">
                {{ point.count }}
            </span>
            <span
                v-if="point.tops.length"
                class="patch-chart-stack chart-pop"
                :style="{ ...pos(point, 0), top: 'auto', bottom: `${layout.height - point.y + 26}px` }"
            >
                <PullMedal
                    v-for="pull in visibleTops(point)"
                    :key="pull.id"
                    :pull="pull"
                    :icon-for="iconFor"
                    :size="medalSize"
                />
                <span v-if="point.tops.length > STACK" class="medal medal-more" :style="{ '--size': `${medalSize}px` }">
                    +{{ point.tops.length - STACK + 1 }}
                </span>
            </span>
            <span v-if="showLabel(i)" class="patch-chart-label" :style="pos(point, layout.bottom + 10)">
                {{ point.label }}
            </span>
        </template>
    </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import PullMedal from './PullMedal.vue';
import { areaPath, linePath } from '../../lib/chartPath.js';

const props = defineProps({
    series: { type: Array, required: true },
    highlight: { type: Number, default: null },
    iconFor: { type: Function, default: () => null },
});

const emit = defineEmits(['hover', 'select']);

const STACK = 5;
const LABEL = 26;
const PLOT = 220;
const AXIS = 30;

const playKey = ref(0);

const dense = computed(() => props.series.length > 16);
const medalSize = computed(() => (dense.value ? 18 : 26));

const layout = computed(() => {
    const stack = Math.min(STACK, Math.max(0, ...props.series.map((point) => point.tops.length)));
    const top = LABEL + stack * (medalSize.value + 4) + 10;

    return { top, bottom: top + PLOT, height: top + PLOT + AXIS };
});

const columnWidth = computed(() => (props.series.length > 1 ? 94 / (props.series.length - 1) : 100));

const points = computed(() => {
    const n = props.series.length;
    const max = Math.max(1, ...props.series.map((point) => point.count));
    const { bottom } = layout.value;

    return props.series.map((point, i) => ({
        ...point,
        x: n === 1 ? 50 : 3 + (i * 94) / (n - 1),
        y: bottom - (point.count / max) * PLOT,
        delay: n === 1 ? 0 : i / (n - 1),
    }));
});

const paths = computed(() => {
    const coords = points.value.map((point) => [point.x, point.y]);

    return { line: linePath(coords), area: areaPath(coords, layout.value.bottom) };
});

const labelEvery = computed(() => Math.ceil(props.series.length / 16));

const showLabel = (i) => i % labelEvery.value === 0 || i === props.series.length - 1;

const visibleTops = (point) => (point.tops.length > STACK ? point.tops.slice(0, STACK - 1) : point.tops);

const pos = (point, y) => ({ left: `${point.x}%`, top: `${y}px`, '--d': point.delay });

const replay = () => {
    playKey.value++;
};

defineExpose({ replay });
</script>

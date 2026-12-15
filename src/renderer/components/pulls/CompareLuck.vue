<template>
    <div class="luck-line" :style="{ height: `${HEIGHT}px` }">
        <svg
            class="chart-svg chart-reveal"
            :viewBox="`0 0 100 ${HEIGHT}`"
            preserveAspectRatio="none"
            aria-hidden="true"
        >
            <line class="luck-line-average" x1="0" x2="100" :y1="y(0)" :y2="y(0)" />
            <line class="chart-axis" x1="0" x2="100" :y1="BOTTOM" :y2="BOTTOM" />
            <path v-for="line in lines" :key="line.name" class="chart-line" :class="line.cls" :d="line.path" />
        </svg>

        <span class="luck-line-label" :style="{ top: `${y(0) - 16}px` }">average</span>

        <template v-for="(period, i) in periods" :key="period.label">
            <span
                v-if="showLabel(i)"
                class="patch-chart-label"
                :style="{ left: `${center(i)}%`, top: `${BOTTOM + 10}px` }"
            >
                {{ period.label }}
            </span>
        </template>

        <span
            v-for="line in lines"
            :key="`end-${line.name}`"
            class="compare-luck-end chart-pop"
            :class="line.cls"
            :style="{ left: `${line.end.x}%`, top: `${line.end.y}px`, '--d': 1 }"
            :title="`${line.name}: ${luckSummary(line.end.value)}`"
        >
            {{ signed(line.end.value) }}
        </span>
    </div>
</template>

<script setup>
import { computed } from 'vue';
import { linePath } from '../../lib/chartPath.js';
import { labelFilter, luckScale } from '../../lib/chartScale.js';
import { useIsMobile } from '../../composables/useIsMobile.js';
import { luckSummary, signed } from '../../../shared/pulls/format.js';

const props = defineProps({
    periods: { type: Array, required: true },
    sides: { type: Array, required: true },
});

const TOP = 22;
const PLOT = 170;
const BOTTOM = TOP + PLOT + 12;
const HEIGHT = BOTTOM + 30;

const n = computed(() => Math.max(1, props.periods.length));

const { isMobile } = useIsMobile();

const width = computed(() => (isMobile.value ? 80 : 88));

const edge = (i) => 2 + (i * width.value) / n.value;
const center = (i) => (edge(i) + edge(i + 1)) / 2;

const showLabel = computed(() => labelFilter(n.value, isMobile.value ? 6 : 16));

const steps = computed(() =>
    props.sides.map((side) => {
        if (!side.pulls.length) return [];

        const first = Math.min(...side.pulls.map((pull) => pull.period));
        const last = Math.max(...side.pulls.map((pull) => pull.period));
        const values = [];
        let value = 0;
        let next = 0;

        for (let period = first; period <= last; period++) {
            while (next < side.points.length && side.points[next].pull.period <= period) {
                value = side.points[next++].value;
            }

            values.push({ period, value });
        }

        return [
            { x: edge(first), value: 0 },
            ...values.map((step) => ({ x: edge(step.period + 1), value: step.value })),
        ];
    }),
);

const scale = computed(() =>
    luckScale(
        steps.value.flat().map((step) => step.value),
        TOP,
        PLOT,
    ),
);

const y = (value) => scale.value.y(value);

const lines = computed(() =>
    props.sides.flatMap((side, s) => {
        const line = steps.value[s];

        if (!line.length) return [];

        const end = line.at(-1);

        return [
            {
                name: side.name,
                cls: side.cls,
                path: linePath(line.map((step) => [step.x, y(step.value)])),
                end: { x: end.x, y: y(end.value), value: Math.round(end.value) },
            },
        ];
    }),
);
</script>

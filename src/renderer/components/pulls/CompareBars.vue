<template>
    <div class="patch-chart" :style="{ height: `${HEIGHT}px` }">
        <svg class="chart-svg" :viewBox="`0 0 100 ${HEIGHT}`" preserveAspectRatio="none" aria-hidden="true">
            <line
                v-for="tick in ticks"
                :key="tick.value"
                class="overview-pulls-grid"
                x1="0"
                x2="100"
                :y1="tick.y"
                :y2="tick.y"
            />
            <line class="chart-axis" x1="0" x2="100" :y1="ZERO" :y2="ZERO" />
        </svg>

        <span
            v-for="tick in ticks"
            :key="`tick-${tick.value}`"
            class="overview-pulls-tick"
            :style="{ top: `${tick.y}px` }"
        >
            {{ Math.abs(tick.value) }}
        </span>

        <span class="luck-line-label" :style="{ top: `${TOP - 18}px` }">{{ sides[0].name }} more</span>
        <span class="luck-line-label" :style="{ top: `${BOTTOM - 14}px` }">{{ sides[1].name }} more</span>

        <button
            v-for="column in columns"
            :key="`hit-${column.index}`"
            class="patch-chart-column"
            :class="{ active: hovered === column.index }"
            :style="{ left: `${column.x - layout.width / 2}%`, width: `${layout.width}%` }"
            :title="titleOf(column)"
            @mouseenter="hovered = column.index"
            @mouseleave="hovered = null"
            @focus="hovered = column.index"
            @blur="hovered = null"
        />

        <template v-for="(column, i) in columns" :key="column.index">
            <span
                v-if="column.diff"
                class="patch-bar"
                :class="[column.diff > 0 ? sides[0].cls : [sides[1].cls, 'down'], { active: hovered === column.index }]"
                :style="{
                    left: `${column.x - barWidth / 2}%`,
                    width: `${barWidth}%`,
                    top: `${Math.min(y(column.diff), ZERO)}px`,
                    height: `${Math.abs(y(column.diff) - ZERO)}px`,
                    '--d': column.delay,
                }"
            />
            <span
                v-if="layout.showLabel(i)"
                class="patch-chart-label"
                :style="{ left: `${column.x}%`, top: `${BOTTOM + 10}px` }"
            >
                {{ column.label }}
            </span>
        </template>
    </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { columnLayout, valueTicks } from '../../lib/chartScale.js';
import { useIsMobile } from '../../composables/useIsMobile.js';
import { periodSeries } from '../../../shared/pulls/insights.js';
import { formatPulls, periodRange } from '../../../shared/pulls/format.js';

const props = defineProps({
    periods: { type: Object, required: true },
    sides: { type: Array, required: true },
});

const TOP = 30;
const PLOT = 200;
const ZERO = TOP + PLOT / 2;
const BOTTOM = TOP + PLOT;
const HEIGHT = BOTTOM + 30;

const hovered = ref(null);

const { isMobile } = useIsMobile();

const layout = computed(() => columnLayout(props.periods.list.length, isMobile.value ? 6 : 16));
const barWidth = computed(() => Math.min(layout.value.width * 0.6, 8));

const columns = computed(() => {
    const series = props.sides.map((side) => periodSeries(side.pulls, props.periods));

    return series[0].map((point, i) => ({
        ...point,
        x: layout.value.x(i),
        delay: layout.value.delay(i),
        counts: series.map((list) => list[i].count),
        diff: point.count - series[1][i].count,
    }));
});

const max = computed(() => Math.max(1, ...columns.value.map((column) => Math.abs(column.diff))));

const y = (value) => ZERO - (value / max.value) * (PLOT / 2);

const ticks = computed(() => {
    const above = valueTicks(max.value, y);

    return [...above, ...above.map((tick) => ({ value: -tick.value, y: y(-tick.value) }))];
});

const titleOf = (column) => {
    const counts = props.sides.map((side, s) => `${side.name}: ${formatPulls(column.counts[s])}`).join('\n');
    const range = column.start ? `\n${periodRange(column.start, column.end)}` : '';

    return `${column.label}${range}\n${counts}`;
};
</script>

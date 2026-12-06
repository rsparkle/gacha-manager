<template>
    <div class="patch-chart" :style="{ height: `${HEIGHT}px` }">
        <svg class="chart-svg" :viewBox="`0 0 100 ${HEIGHT}`" preserveAspectRatio="none" aria-hidden="true">
            <line class="chart-axis" x1="0" x2="100" :y1="BOTTOM" :y2="BOTTOM" />
        </svg>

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
            <template v-for="(bar, side) in column.bars" :key="side">
                <span
                    class="patch-bar"
                    :class="[bar.cls, { active: hovered === column.index }]"
                    :style="{
                        left: `${column.x - groupWidth / 2 + side * barWidth}%`,
                        width: `${barWidth - BAR_GAP}%`,
                        top: `${bar.y}px`,
                        height: `${BOTTOM - bar.y}px`,
                        '--d': column.delay,
                    }"
                />
                <span
                    v-if="bar.count && (!dense || hovered === column.index)"
                    class="patch-chart-count chart-pop"
                    :class="bar.cls"
                    :style="{
                        left: `${column.x - groupWidth / 2 + side * barWidth + (barWidth - BAR_GAP) / 2}%`,
                        top: `${bar.y - 6}px`,
                        '--d': column.delay,
                    }"
                >
                    {{ bar.count }}
                </span>
            </template>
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
import { columnLayout } from '../../lib/chartScale.js';
import { periodSeries } from '../../../shared/pulls/insights.js';
import { formatPulls, periodRange } from '../../../shared/pulls/format.js';

const props = defineProps({
    periods: { type: Object, required: true },
    sides: { type: Array, required: true },
});

const TOP = 30;
const PLOT = 200;
const BOTTOM = TOP + PLOT;
const HEIGHT = BOTTOM + 30;
const BAR_GAP = 0.3;

const hovered = ref(null);

const dense = computed(() => props.periods.list.length > 12);
const layout = computed(() => columnLayout(props.periods.list.length, 16));
const groupWidth = computed(() => Math.min(layout.value.width * 0.7, 12));
const barWidth = computed(() => groupWidth.value / props.sides.length);

const columns = computed(() => {
    const series = props.sides.map((side) => periodSeries(side.pulls, props.periods));
    const max = Math.max(1, ...series.flat().map((point) => point.count));

    return series[0].map((point, i) => ({
        ...point,
        x: layout.value.x(i),
        delay: layout.value.delay(i),
        bars: props.sides.map((side, s) => ({
            cls: side.cls,
            name: side.name,
            count: series[s][i].count,
            y: BOTTOM - (series[s][i].count / max) * PLOT,
        })),
    }));
});

const titleOf = (column) => {
    const counts = column.bars.map((bar) => `${bar.name}: ${formatPulls(bar.count)}`).join('\n');
    const range = column.start ? `\n${periodRange(column.start, column.end)}` : '';

    return `${column.label}${range}\n${counts}`;
};
</script>

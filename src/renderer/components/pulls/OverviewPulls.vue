<template>
    <div class="patch-chart" :class="{ dense }" :style="{ height: `${HEIGHT}px` }">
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
            <line class="chart-axis" x1="0" x2="100" :y1="BOTTOM" :y2="BOTTOM" />
        </svg>

        <span
            v-for="tick in ticks"
            :key="`tick-${tick.value}`"
            class="overview-pulls-tick"
            :style="{ top: `${tick.y}px` }"
        >
            {{ tick.value }}
        </span>

        <span
            v-for="bar in bars"
            :key="`hit-${bar.month}`"
            class="patch-chart-column overview-pulls-column"
            :style="{ left: `${bar.x - layout.width / 2}%`, width: `${layout.width}%` }"
            :title="bar.title"
        />

        <template v-for="(bar, i) in bars" :key="bar.month">
            <span
                v-for="segment in bar.segments"
                :key="segment.name"
                class="overview-pulls-segment"
                :class="{ cap: segment.cap }"
                :style="{
                    left: `${bar.x - barWidth / 2}%`,
                    width: `${barWidth}%`,
                    top: `${segment.top}px`,
                    height: `${segment.height}px`,
                    '--line': segment.color,
                }"
            />
            <span
                v-if="bar.total && !dense"
                class="patch-chart-count overview-pulls-count chart-pop"
                :style="{ left: `${bar.x}%`, top: `${bar.top - 6}px`, '--d': bar.delay }"
            >
                {{ bar.total }}
            </span>
            <span
                v-if="layout.showLabel(i)"
                class="patch-chart-label"
                :style="{ left: `${bar.x}%`, top: `${BOTTOM + 10}px` }"
            >
                {{ bar.label }}
            </span>
        </template>
    </div>
</template>

<script setup>
import { computed } from 'vue';
import { columnLayout, valueTicks } from '../../lib/chartScale.js';
import { useIsMobile } from '../../composables/useIsMobile.js';
import { monthPeriods } from '../../../shared/pulls/insights.js';
import { formatPulls } from '../../../shared/pulls/format.js';

const props = defineProps({
    series: { type: Array, required: true },
});

const TOP = 26;
const PLOT = 200;
const BOTTOM = TOP + PLOT;
const HEIGHT = BOTTOM + 30;
const GAP = 2;

const months = computed(() => {
    const keys = props.series.flatMap((line) => [...line.months.keys()]).sort();

    if (!keys.length) return [];

    const last = [keys.at(-1), new Date().toISOString().slice(0, 7)].sort().at(-1);

    return monthPeriods(keys[0], last).map(({ label, start }) => ({
        key: start.slice(0, 7),
        label,
        date: new Date(`${start}T00:00:00Z`),
    }));
});

const { isMobile } = useIsMobile();

const dense = computed(() => months.value.length > (isMobile.value ? 8 : 24));
const layout = computed(() => columnLayout(months.value.length, isMobile.value ? 5 : 12));
const barWidth = computed(() => Math.min(layout.value.width * 0.6, 8));

const totals = computed(() =>
    months.value.map(({ key }) => props.series.reduce((sum, line) => sum + (line.months.get(key) ?? 0), 0)),
);
const max = computed(() => Math.max(1, ...totals.value));

const ticks = computed(() => valueTicks(max.value, (value) => BOTTOM - (value / max.value) * PLOT));

const bars = computed(() => {
    const counts = totals.value;

    return months.value.map(({ key, label, date }, i) => {
        const parts = props.series
            .map((line) => ({ name: line.name, color: line.color, count: line.months.get(key) ?? 0 }))
            .filter((part) => part.count)
            .sort((a, b) => a.count - b.count);
        let floor = BOTTOM;

        const segments = parts.map((part, s) => {
            const height = (part.count / max.value) * PLOT;
            const segment = {
                ...part,
                top: floor - height,
                height: Math.max(1, height - (s > 0 ? GAP : 0)),
                cap: s === parts.length - 1,
            };

            floor -= height;

            return segment;
        });

        return {
            month: key,
            x: layout.value.x(i),
            top: floor,
            total: counts[i],
            delay: layout.value.delay(i),
            segments,
            label,
            title: [
                `${date.toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })}: ${formatPulls(counts[i])}`,
                ...[...parts].reverse().map((part) => `${part.name}: ${part.count.toLocaleString('en')}`),
            ].join('\n'),
        };
    });
});
</script>

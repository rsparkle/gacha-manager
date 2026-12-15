<template>
    <div class="patch-chart savings-chart" :class="{ 'has-hover': hovered }" :style="{ height: `${HEIGHT}px` }">
        <svg
            class="chart-svg chart-reveal"
            :viewBox="`0 0 100 ${HEIGHT}`"
            preserveAspectRatio="none"
            aria-hidden="true"
        >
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
            <template v-for="line in drawn" :key="line.id">
                <path
                    class="chart-line overview-luck-line savings-line"
                    :class="{ lit: hovered === line.id }"
                    :style="{ '--line': line.color }"
                    :d="line.path"
                />
                <path
                    class="savings-line-hit"
                    :d="line.path"
                    @mouseenter="hovered = line.id"
                    @mouseleave="hovered = null"
                />
            </template>
        </svg>

        <span
            v-for="tick in ticks"
            :key="`tick-${tick.value}`"
            class="overview-pulls-tick"
            :style="{ top: `${tick.y}px` }"
        >
            {{ tick.value }}
        </span>

        <template v-for="(label, i) in labels" :key="label">
            <span v-if="showLabel(i)" class="patch-chart-label" :style="{ left: `${x(i)}%`, top: `${BOTTOM + 10}px` }">
                {{ label }}
            </span>
        </template>

        <template v-for="line in drawn" :key="`dots-${line.id}`">
            <span
                v-for="point in line.points"
                :key="point.label"
                class="chart-dot savings-dot"
                :class="{ lit: hovered === line.id }"
                :style="{ left: `${point.x}%`, top: `${point.y}px`, '--line': line.color }"
                :title="`${line.name} · ${point.label}: ${formatPulls(point.value)}`"
                @mouseenter="hovered = line.id"
                @mouseleave="hovered = null"
            />
            <span
                class="chart-end-label savings-end chart-pop"
                :class="{ lit: hovered === line.id }"
                :style="{ left: `${line.end.x}%`, top: `${line.end.labelY}px`, '--line': line.color, '--d': 1 }"
                :title="line.name"
                @mouseenter="hovered = line.id"
                @mouseleave="hovered = null"
            >
                {{ line.end.value.toLocaleString('en') }}
            </span>
        </template>
    </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { linePath } from '../../lib/chartPath.js';
import { labelFilter, spreadLabels, valueTicks } from '../../lib/chartScale.js';
import { useIsMobile } from '../../composables/useIsMobile.js';
import { formatPulls } from '../../../shared/pulls/format.js';

const props = defineProps({
    labels: { type: Array, required: true },
    lines: { type: Array, required: true },
});

const TOP = 22;
const PLOT = 170;
const BOTTOM = TOP + PLOT;
const HEIGHT = BOTTOM + 30;
const LEFT = 4;
const WIDTH = 84;
const LABEL_GAP = 16;

const hovered = ref(null);

const gaps = computed(() => props.labels.length - 1);
const x = (i) => (gaps.value > 0 ? LEFT + (i * WIDTH) / gaps.value : LEFT + WIDTH / 2);
const { isMobile } = useIsMobile();

const showLabel = computed(() => labelFilter(props.labels.length, isMobile.value ? 5 : 12));

const max = computed(() => Math.max(1, ...props.lines.flatMap((line) => [...line.values.values()])));
const y = (value) => BOTTOM - (value / max.value) * PLOT;

const ticks = computed(() => valueTicks(max.value, y));

const drawn = computed(() =>
    spreadLabels(
        props.lines.map((line) => {
            const points = props.labels.flatMap((label, i) =>
                line.values.has(label)
                    ? [{ label, value: line.values.get(label), x: x(i), y: y(line.values.get(label)) }]
                    : [],
            );
            const last = points.at(-1);

            return {
                id: line.id,
                name: line.name,
                color: line.color,
                points,
                path: linePath(points.map((point) => [point.x, point.y])),
                end: { x: last.x, y: last.y, labelY: last.y, value: last.value },
            };
        }),
        LABEL_GAP,
    ),
);
</script>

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
            <path
                v-for="line in drawn"
                :key="line.name"
                class="chart-line overview-luck-line"
                :style="{ '--line': line.color }"
                :d="line.path"
            />
        </svg>

        <span class="luck-line-label" :style="{ top: `${y(0) - 16}px` }">average</span>

        <span
            v-for="tick in ticks"
            :key="tick.label"
            class="patch-chart-label"
            :style="{ left: `max(${tick.x}%, 16px)`, top: `${BOTTOM + 10}px` }"
        >
            {{ tick.label }}
        </span>

        <span
            v-for="line in drawn"
            :key="`end-${line.name}`"
            class="chart-end-label overview-luck-end chart-pop"
            :style="{ left: `${line.end.x}%`, top: `${line.end.labelY}px`, '--line': line.color, '--d': 1 }"
            :title="`${line.name}: ${luckSummary(line.end.value)}`"
        >
            {{ signed(line.end.value) }}
        </span>
    </div>
</template>

<script setup>
import { computed } from 'vue';
import { linePath } from '../../lib/chartPath.js';
import { luckScale, spreadLabels } from '../../lib/chartScale.js';
import { useIsMobile } from '../../composables/useIsMobile.js';
import { luckSummary, signed } from '../../../shared/pulls/format.js';

const props = defineProps({
    lines: { type: Array, required: true },
});

const TOP = 22;
const PLOT = 170;
const BOTTOM = TOP + PLOT + 12;
const HEIGHT = BOTTOM + 30;
const LEFT = 2;
const LABEL_GAP = 16;

const { isMobile } = useIsMobile();

const width = computed(() => (isMobile.value ? 80 : 88));

const range = computed(() => {
    const times = props.lines.flatMap((line) => [line.start, ...line.points.map((point) => point.time)]);

    return { from: Math.min(...times), to: Math.max(...times, Date.now()) };
});

const x = (time) => LEFT + ((time - range.value.from) / Math.max(1, range.value.to - range.value.from)) * width.value;

const scale = computed(() =>
    luckScale(
        props.lines.flatMap((line) => line.points.map((point) => point.value)),
        TOP,
        PLOT,
    ),
);

const y = (value) => scale.value.y(value);

const ticks = computed(() => {
    const from = new Date(range.value.from);
    const to = new Date(range.value.to);
    const years = to.getUTCFullYear() - from.getUTCFullYear();
    const months = years >= 2 ? 12 : years >= 1 ? 6 : 3;
    const list = [];
    const cursor = new Date(Date.UTC(from.getUTCFullYear(), Math.ceil(from.getUTCMonth() / months) * months, 1));

    while (cursor <= to) {
        list.push({
            x: x(cursor.getTime()),
            label:
                months === 12
                    ? String(cursor.getUTCFullYear())
                    : cursor.toLocaleDateString('en', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
        });
        cursor.setUTCMonth(cursor.getUTCMonth() + months);
    }

    return list;
});

const drawn = computed(() =>
    spreadLabels(
        props.lines
            .filter((line) => line.points.length)
            .map((line) => {
                const coords = [[x(line.start), y(0)], ...line.points.map((point) => [x(point.time), y(point.value)])];
                const last = line.points.at(-1);

                coords.push([x(range.value.to), y(last.value)]);

                return {
                    name: line.name,
                    color: line.color,
                    path: linePath(coords),
                    end: {
                        x: x(range.value.to),
                        y: y(last.value),
                        labelY: y(last.value),
                        value: Math.round(last.value),
                    },
                };
            }),
        LABEL_GAP,
    ),
);
</script>

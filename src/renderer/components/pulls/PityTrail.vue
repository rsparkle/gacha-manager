<template>
    <div ref="scroller" class="pity-trail">
        <div class="pity-trail-inner" :style="{ width: `max(100%, ${width}px)`, height: `${HEIGHT}px` }">
            <svg class="chart-svg" :viewBox="`0 0 ${width} ${HEIGHT}`" preserveAspectRatio="none" aria-hidden="true">
                <rect
                    v-if="rule?.soft"
                    class="pity-trail-band"
                    x="0"
                    :y="y(max)"
                    :width="width"
                    :height="y(rule.soft - 1) - y(max)"
                />
                <path class="chart-area" :d="paths.area" />
                <path class="chart-line" :d="paths.line" />
            </svg>

            <PullMedal
                v-for="peak in peaks"
                :key="peak.pull.id"
                class="pity-trail-medal"
                :pull="peak.pull"
                :icon-for="iconFor"
                :size="22"
                :style="{ left: `${peak.x}%`, top: `${peak.y - 4}px` }"
            />

            <span class="pity-trail-now" :style="{ top: `${y(trail.current) - 20}px` }">now · {{ trail.current }}</span>
        </div>
    </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import PullMedal from './PullMedal.vue';
import { pityTrail } from '../../../shared/pulls/insights.js';
import { areaPath, linePath } from '../../lib/chartPath.js';

const props = defineProps({
    pulls: { type: Array, required: true },
    rule: { type: Object, default: null },
    iconFor: { type: Function, default: () => null },
});

const STEP = 4;
const TOP = 40;
const PLOT = 170;
const HEIGHT = TOP + PLOT + 6;

const scroller = ref(null);

const trail = computed(() => pityTrail(props.pulls));

const width = computed(() => Math.max(1, (trail.value.points.length + 1) * STEP));

const max = computed(() => props.rule?.hard ?? Math.max(10, ...trail.value.points.map((point) => point.pity)));

const y = (pity) => TOP + PLOT - (Math.min(pity, max.value) / max.value) * PLOT;

const paths = computed(() => {
    const coords = trail.value.points.map((point, i) => [i * STEP + STEP / 2, y(point.pity)]);

    coords.push([width.value, y(trail.value.current)]);

    return { line: linePath(coords), area: areaPath(coords, y(0)) };
});

const peaks = computed(() =>
    trail.value.points.flatMap((point, i) =>
        point.top ? [{ pull: point.top, x: ((i * STEP + STEP / 2) / width.value) * 100, y: y(point.pity) }] : [],
    ),
);

watch(
    () => props.pulls,
    async () => {
        await nextTick();

        if (scroller.value) scroller.value.scrollLeft = scroller.value.scrollWidth;
    },
    { immediate: true, flush: 'post' },
);
</script>

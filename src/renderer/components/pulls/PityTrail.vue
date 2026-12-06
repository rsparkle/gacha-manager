<template>
    <div class="chart-wrap chart-zoom-host">
        <button v-if="zoomed" class="pulls-btn chart-reset" @click="reset">Reset zoom</button>

        <div ref="frame" class="pity-trail chart-zoom chart-pinch" :class="{ dense, zoomed, dragging }" v-on="events">
            <div class="pity-trail-inner" :style="{ height: `${HEIGHT}px` }">
                <svg
                    class="chart-svg chart-reveal"
                    :viewBox="`${start * span} 0 ${(end - start) * span} ${HEIGHT}`"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                >
                    <rect
                        v-if="rule?.soft"
                        class="pity-trail-band"
                        x="0"
                        :y="y(max)"
                        :width="span"
                        :height="y(rule.soft - 1) - y(max)"
                    />
                    <path class="chart-area" :d="paths.area" />
                    <path class="chart-line" :d="paths.line" />
                </svg>

                <PullAvatar
                    v-for="peak in peaks"
                    :key="peak.pull.id"
                    class="pity-trail-avatar chart-pop"
                    :pull="peak.pull"
                    :size="avatarSize"
                    :style="{ left: `${place(peak.x)}%`, top: `${peak.y - 4}px`, '--d': peak.x / 100 }"
                    :titled="false"
                    :class="{ lit: peak.pull.id === highlight }"
                    @mouseenter="enter(peak.pull, $event)"
                    @mouseleave="leave"
                />
            </div>
        </div>

        <PullTip :tip="tip" />
    </div>
</template>

<script setup>
import { computed, watch } from 'vue';
import PullAvatar from './PullAvatar.vue';
import PullTip from './PullTip.vue';
import { pityTrail } from '../../../shared/pulls/insights.js';
import { areaPath, linePath } from '../../lib/chartPath.js';
import { useChartZoom } from '../../composables/useChartZoom.js';
import { usePullTip } from '../../composables/usePullTip.js';

const props = defineProps({
    pulls: { type: Array, required: true },
    rule: { type: Object, default: null },
    highlight: { type: [String, Number], default: null },
});

const emit = defineEmits(['hover']);

const STEP = 4;
const TOP = 40;
const PLOT = 170;
const HEIGHT = TOP + PLOT + 6;
const MIN_PULLS = 30;
const AVATAR_MAX = 36;

const trail = computed(() => pityTrail(props.pulls));

const span = computed(() => Math.max(1, (trail.value.points.length + 1) * STEP));

const { frame, start, end, zoomed, dragging, progress, place, events, reset } = useChartZoom(
    () => props.pulls,
    () => MIN_PULLS / Math.max(1, trail.value.points.length),
    { pinch: true },
);

const { tip, enter, leave } = usePullTip(emit);

watch([start, end], leave);

const avatarSize = computed(() => {
    const base = trail.value.points.length > 400 ? 14 : 22;

    return base + (AVATAR_MAX - base) * progress.value;
});

const dense = computed(() => avatarSize.value < 18);

const max = computed(() => props.rule?.hard ?? Math.max(10, ...trail.value.points.map((point) => point.pity)));

const y = (pity) => TOP + PLOT - (Math.min(pity, max.value) / max.value) * PLOT;

const paths = computed(() => {
    const coords = trail.value.points.map((point, i) => [i * STEP + STEP / 2, y(point.pity)]);

    coords.push([span.value, y(trail.value.current)]);

    return { line: linePath(coords), area: areaPath(coords, y(0)) };
});

const peaks = computed(() =>
    trail.value.points.flatMap((point, i) =>
        point.top ? [{ pull: point.top, x: ((i * STEP + STEP / 2) / span.value) * 100, y: y(point.pity) }] : [],
    ),
);
</script>

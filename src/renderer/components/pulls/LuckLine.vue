<template>
    <div class="chart-wrap chart-zoom-host">
        <button v-if="zoomed" class="pulls-btn chart-reset" @click="reset">Reset zoom</button>

        <div class="luck-line-body">
            <div class="luck-line-axis" :style="{ height: `${HEIGHT}px` }" aria-hidden="true">
                <span v-for="tick in ticks" :key="tick" class="luck-line-tick" :style="{ top: `${y(tick)}px` }">{{
                    tickLabel(tick)
                }}</span>
            </div>

            <div ref="frame" class="luck-line-plot chart-zoom chart-pinch" :class="{ zoomed, dragging }" v-on="events">
                <div class="luck-line" :class="{ dense }" :style="{ height: `${HEIGHT}px` }">
                    <svg
                        class="chart-svg chart-reveal"
                        :viewBox="`${start * 100} 0 ${(end - start) * 100} ${HEIGHT}`"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                    >
                        <line
                            v-for="tick in ticks.filter((tick) => tick !== 0)"
                            :key="tick"
                            class="luck-line-grid"
                            x1="0"
                            x2="100"
                            :y1="y(tick)"
                            :y2="y(tick)"
                        />
                        <line class="luck-line-average" x1="0" x2="100" :y1="y(0)" :y2="y(0)" />
                        <path class="chart-line" :d="path" />
                    </svg>

                    <span class="luck-line-label" :style="{ top: `${y(0) - 16}px` }">average</span>

                    <div class="chart-track" :style="track">
                        <PullAvatar
                            v-for="point in placed"
                            :key="point.pull.id"
                            class="luck-line-avatar chart-pop"
                            :pull="point.pull"
                            :size="avatarSize"
                            :style="{ left: `${point.x}%`, top: `${point.y}px`, '--d': point.delay }"
                            :titled="false"
                            :class="{ lit: point.pull.id === highlight }"
                            @mouseenter="enter(point.pull, $event)"
                            @mouseleave="leave"
                        />
                    </div>
                </div>
            </div>
        </div>

        <PullTip :tip="tip" />
    </div>
</template>

<script setup>
import { computed, watch } from 'vue';
import PullAvatar from './PullAvatar.vue';
import PullTip from './PullTip.vue';
import { linePath } from '../../lib/chartPath.js';
import { luckScale, niceStep } from '../../lib/chartScale.js';
import { useChartZoom } from '../../composables/useChartZoom.js';
import { usePullTip } from '../../composables/usePullTip.js';

const props = defineProps({
    points: { type: Array, required: true },
    highlight: { type: [String, Number], default: null },
});

const emit = defineEmits(['hover']);

const TOP = 22;
const PLOT = 170;
const HEIGHT = TOP + PLOT + 22;
const MIN_POINTS = 6;
const AVATAR_MAX = 36;

const { frame, start, end, zoomed, dragging, progress, track, events, reset } = useChartZoom(
    () => props.points,
    () => MIN_POINTS / Math.max(1, props.points.length),
    { pinch: true },
);

const { tip, enter, leave } = usePullTip(emit);

watch([start, end], leave);

const avatarSize = computed(() => {
    const base = props.points.length > 40 ? 12 : 22;

    return base + (AVATAR_MAX - base) * progress.value;
});

const dense = computed(() => avatarSize.value < 18);

const scale = computed(() =>
    luckScale(
        props.points.map((point) => point.value),
        TOP,
        PLOT,
    ),
);

const TICKS = 4;

const ticks = computed(() => {
    const { low, high } = scale.value;
    const step = niceStep((high - low) / TICKS);
    const first = Math.ceil(low / step);
    const last = Math.floor(high / step);

    return Array.from({ length: last - first + 1 }, (_, i) => Math.round((first + i) * step));
});

const tickLabel = (value) => (value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : '0');

const y = (value) => scale.value.y(value);

const x = (i) => 2 + (i * 96) / Math.max(1, props.points.length);

const placed = computed(() =>
    props.points.map((point, i) => ({
        ...point,
        x: x(i + 1),
        y: y(point.value),
        delay: (i + 1) / props.points.length,
    })),
);

const path = computed(() => linePath([[x(0), y(0)], ...placed.value.map((point) => [point.x, point.y])]));
</script>

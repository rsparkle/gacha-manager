<template>
    <div class="chart-wrap">
        <PullsEmpty v-if="!histogram.total">No {{ game.topName }} on this banner yet</PullsEmpty>

        <div v-else ref="root" class="pity-histogram" :class="{ dense: layout.dense }" :style="rootStyle">
            <div v-if="softLeft !== null" class="pity-histogram-soft" :style="{ left: `${softLeft}%` }">
                <span class="pity-histogram-soft-label">soft pity {{ histogram.soft.pity }}</span>
            </div>

            <ol v-if="width" class="pity-histogram-buckets">
                <li v-for="(bucket, i) in stacks" :key="bucket.from" class="pity-histogram-bucket">
                    <div class="pity-histogram-plot">
                        <span
                            class="pity-histogram-stack chart-pop"
                            :style="{ '--d': delayOf(i), '--cols': bucket.cols }"
                        >
                            <PullAvatar
                                v-for="(pull, j) in bucket.pulls"
                                :key="pull.id"
                                :pull="pull"
                                :size="layout.size"
                                :style="{
                                    gridColumn: Math.floor(j / bucket.rows) + 1,
                                    gridRow: bucket.rows - (j % bucket.rows),
                                }"
                                :titled="false"
                                :class="{ lit: pull.id === highlight }"
                                @mouseenter="enter(pull, $event)"
                                @mouseleave="leave"
                            />
                        </span>
                    </div>
                    <span v-if="showLabel(i)" class="pity-histogram-label">{{ labelOf(bucket) }}</span>
                </li>
            </ol>
        </div>

        <PullTip :tip="tip" />
    </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import PullsEmpty from './PullsEmpty.vue';
import PullAvatar from './PullAvatar.vue';
import PullTip from './PullTip.vue';
import { staggerDelay } from '../../lib/chartScale.js';
import { useElementWidth } from '../../composables/useElementWidth.js';
import { usePullGame } from '../../composables/usePullGame.js';
import { usePullTip } from '../../composables/usePullTip.js';

const props = defineProps({
    histogram: { type: Object, required: true },
    highlight: { type: [String, Number], default: null },
});

const emit = defineEmits(['hover']);

const game = usePullGame();

const { tip, enter, leave } = usePullTip(emit);

const GAP = 3;
const SIZES = [20, 14, 10];
const MAX_PLOT = 200;
const MIN_PLOT = 80;
const COLUMN_PAD = 8;
const MIN_LABEL_WIDTH = 44;

const root = ref(null);
const width = useElementWidth(root);

const columnWidth = computed(() => width.value / props.histogram.buckets.length);

const fit = (size) => {
    const step = size + GAP;
    const perRow = Math.max(1, Math.floor((columnWidth.value - COLUMN_PAD + GAP) / step));
    const rows = Math.max(1, ...props.histogram.buckets.map((bucket) => Math.ceil(bucket.pulls.length / perRow)));

    return { size, step, perRow, plot: Math.max(MIN_PLOT, rows * step), dense: size < SIZES[0] };
};

const layout = computed(() => {
    for (const size of SIZES) {
        const candidate = fit(size);

        if (candidate.plot <= MAX_PLOT) return candidate;
    }

    return fit(SIZES.at(-1));
});

const stacks = computed(() =>
    props.histogram.buckets.map((bucket) => {
        const rows = Math.max(1, Math.ceil(bucket.pulls.length / layout.value.perRow));

        return {
            ...bucket,
            rows,
            cols: Math.max(1, Math.ceil(bucket.pulls.length / rows)),
            pulls: [...bucket.pulls].sort((a, b) => a.pity - b.pity),
        };
    }),
);

const rootStyle = computed(() => ({
    '--buckets': props.histogram.buckets.length,
    '--plot': `${layout.value.plot}px`,
    '--stack': `${layout.value.perRow * layout.value.step - GAP}px`,
    '--gap': `${GAP}px`,
}));

const softLeft = computed(() => {
    const { soft, buckets } = props.histogram;
    const index = soft ? buckets.findIndex((bucket) => bucket.from === soft.pity) : -1;

    return index >= 0 ? (index / buckets.length) * 100 : null;
});

const delayOf = (i) => staggerDelay(i, props.histogram.buckets.length);

const labelEvery = computed(() => Math.max(1, Math.ceil(MIN_LABEL_WIDTH / columnWidth.value)));

const showLabel = (i) => i % labelEvery.value === 0;

const labelOf = (bucket) => (bucket.from === bucket.to ? bucket.from : `${bucket.from}–${bucket.to}`);
</script>

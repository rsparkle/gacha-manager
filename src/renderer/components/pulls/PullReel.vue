<template>
    <section class="dash-section pull-reel">
        <header class="dash-head">
            <h3 class="dash-title">Pull reel</h3>
            <div class="dash-actions reel-nav">
                <button class="pulls-btn" @click="replay">Replay</button>
                <button class="pulls-btn" :disabled="!previous" @click="go(previous)">
                    {{ previous ? periodLabel(previous) : '-' }}
                </button>
                <strong class="reel-current">{{ currentLabel }}</strong>
                <button class="pulls-btn" :disabled="!next" @click="go(next)">
                    {{ next ? periodLabel(next) : '-' }}
                </button>
            </div>
        </header>

        <p v-if="periodPulls.length === 0" class="pulls-content-empty">No pulls in this {{ periods.kind }}.</p>

        <template v-else>
            <div class="reel-track-row">
                <span class="dash-sub">{{ periodPulls.length }} pulls</span>
                <div class="reel-track">
                    <button
                        v-for="(size, index) in pageSizes"
                        :key="index"
                        class="reel-track-page"
                        :class="{ active: index === page }"
                        :style="{ flexGrow: size }"
                        :aria-label="`Pulls ${index * PAGE + 1} to ${index * PAGE + size}`"
                        @click="page = index"
                    />
                </div>
                <span class="dash-sub">showing {{ page * PAGE + 1 }}–{{ page * PAGE + shown.length }}</span>
            </div>

            <div :key="`${current}-${page}-${playKey}`" class="reel-groups">
                <div v-for="group in groups" :key="group.start" class="reel-group">
                    <span class="reel-group-label">Pulls {{ group.start }}–{{ group.end }}</span>
                    <div class="reel-cards">
                        <span
                            v-for="pull in group.pulls"
                            :key="pull.id"
                            class="reel-card"
                            :class="pull.rank ? `rank-${pull.rank}` : 'rank-low'"
                            :style="{ '--i': pull.order }"
                            :title="cardTitle(pull)"
                        >
                            <ItemIcon v-if="pull.rank" :file="iconFor(pull)" :alt="pull.name">
                                {{ String(pull.name).slice(0, 2) }}
                            </ItemIcon>
                        </span>
                    </div>
                </div>
            </div>
        </template>
    </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import ItemIcon from './ItemIcon.vue';

const props = defineProps({
    pulls: { type: Array, required: true },
    periods: { type: Object, required: true },
    period: { type: Number, default: null },
    iconFor: { type: Function, default: () => null },
});

const emit = defineEmits(['update:period']);

const PAGE = 60;
const GROUP = 10;

const chunk = (list, size) =>
    Array.from({ length: Math.ceil(list.length / size) }, (_, index) => list.slice(index * size, (index + 1) * size));

const page = ref(0);
const playKey = ref(0);

const active = computed(() => [...new Set(props.pulls.map((pull) => pull.period))]);

const current = computed(() => props.period ?? active.value.at(-1) ?? 0);

const position = computed(() => active.value.findLastIndex((index) => index <= current.value));

const previous = computed(() => {
    const index = active.value[position.value] === current.value ? position.value - 1 : position.value;

    return index >= 0 ? { index: active.value[index] } : null;
});

const next = computed(() => {
    const index = active.value[position.value + 1];

    return index === undefined ? null : { index };
});

const periodLabel = ({ index }) => props.periods.list[index]?.label ?? '';

const currentLabel = computed(() => {
    const label = periodLabel({ index: current.value });

    return props.periods.kind === 'patch' ? `Patch ${label}` : label;
});

const periodPulls = computed(() => props.pulls.filter((pull) => pull.period === current.value));

const pageSizes = computed(() =>
    Array.from({ length: Math.ceil(periodPulls.value.length / PAGE) }, (_, index) =>
        Math.min(PAGE, periodPulls.value.length - index * PAGE),
    ),
);

const shown = computed(() =>
    periodPulls.value.slice(page.value * PAGE, page.value * PAGE + PAGE).map((pull, order) => ({ ...pull, order })),
);

const groups = computed(() =>
    chunk(shown.value, GROUP).map((pulls, index) => {
        const start = page.value * PAGE + index * GROUP + 1;

        return { start, end: start + pulls.length - 1, pulls };
    }),
);

const cardTitle = (pull) =>
    [pull.name, pull.pity && `pity ${pull.pity}`, pull.time.slice(0, 16)].filter(Boolean).join(' · ');

const go = (target) => emit('update:period', target.index);

const replay = () => {
    playKey.value++;
};

watch([current, () => props.pulls], () => {
    page.value = 0;
});
</script>

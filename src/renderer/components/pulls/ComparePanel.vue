<template>
    <div class="pulls-stats">
        <section class="dash-section">
            <header class="dash-head">
                <h3 class="dash-title">Compare</h3>
                <div class="dash-actions compare-picker">
                    <span class="compare-name">
                        <span class="compare-dot" />
                        {{ accountName(account) }}
                    </span>
                    <span class="compare-vs">vs</span>
                    <span class="compare-name compare-b">
                        <span class="compare-dot" />
                        <select v-if="others.length > 1" v-model="otherId" class="pulls-select">
                            <option v-for="option in others" :key="option.id" :value="option.id">
                                {{ accountName(option) }}
                            </option>
                        </select>
                        <template v-else>{{ accountName(other) }}</template>
                    </span>
                </div>
            </header>

            <p v-if="loading" class="pulls-content-empty">Loading…</p>
            <PullsEmpty v-else-if="emptySides.length">
                No pulls on the selected banners for {{ emptySides.map((side) => side.name).join(' or ') }} yet.
            </PullsEmpty>

            <div v-else class="compare-summary">
                <div v-for="row in rows" :key="row.id" class="compare-row">
                    <strong class="compare-value" :class="{ lead: row.lead[0] }">{{ row.text[0] }}</strong>
                    <span class="compare-track left">
                        <span class="compare-fill" :style="{ width: `${row.share[0] * 100}%` }" />
                    </span>
                    <span class="compare-label">{{ row.label }}</span>
                    <span class="compare-track compare-b">
                        <span class="compare-fill" :style="{ width: `${row.share[1] * 100}%` }" />
                    </span>
                    <strong class="compare-value right" :class="{ lead: row.lead[1] }">{{ row.text[1] }}</strong>
                </div>
            </div>
        </section>

        <section v-if="ready && chartTab" class="dash-section">
            <header class="dash-head">
                <ChartTabs :tabs="chartTabs" :active="chartTab.id" @select="chartId = $event" />

                <div v-if="chartTab.id === 'trail' || chartTab.id === 'histogram'" class="dash-actions">
                    <BannerSelect v-model="trailBannerId" :banners="trailOptions" />
                </div>
            </header>

            <CompareBars v-if="chartTab.id === 'patch'" :periods="periods" :sides="sides" />

            <div v-else-if="chartTab.id === 'trail'" class="compare-stack">
                <div v-for="side in trailSides" :key="side.cls" :class="side.cls">
                    <p class="compare-side-head">
                        <span class="compare-dot" />
                        {{ side.name }}
                        <span class="dash-sub">{{ formatPulls(side.trail.length) }}</span>
                    </p>
                    <PityTrail
                        v-if="side.trail.length"
                        :key="`${trailBanner.id}-${side.cls}`"
                        :pulls="side.trail"
                        :rule="trailBanner.rule"
                        :highlight="hoveredPull"
                        @hover="hoveredPull = $event"
                    />
                    <PullsEmpty v-else>No pulls on this banner</PullsEmpty>
                </div>
            </div>

            <div v-else-if="chartTab.id === 'histogram'" class="dash-columns">
                <div v-for="(side, s) in sides" :key="side.cls" :class="side.cls">
                    <p class="compare-side-head">
                        <span class="compare-dot" />
                        {{ side.name }}
                        <span v-if="histograms[s].soft" class="dash-sub">
                            {{ formatPercent(histograms[s].soft.share) }} in soft pity
                        </span>
                    </p>
                    <PityHistogram :histogram="histograms[s]" :highlight="hoveredPull" @hover="hoveredPull = $event" />
                </div>
            </div>

            <CompareLuck v-else :periods="periods.list" :sides="luckSides" />
        </section>
    </div>
</template>

<script setup>
import { computed, ref, shallowRef, watch } from 'vue';
import PullsEmpty from './PullsEmpty.vue';
import BannerSelect from './BannerSelect.vue';
import ChartTabs from './ChartTabs.vue';
import CompareBars from './CompareBars.vue';
import CompareLuck from './CompareLuck.vue';
import PityTrail from './PityTrail.vue';
import PityHistogram from './PityHistogram.vue';
import { usePicked } from '../../composables/usePicked.js';
import { usePullGame } from '../../composables/usePullGame.js';
import { usePulls } from '../../composables/usePulls.js';
import {
    analyzeEntry,
    analyzeFor,
    luckSeries,
    pityHistogram,
    pullSummary,
    rulesOf,
    topsOf,
} from '../../../shared/pulls/insights.js';
import { SUMMARY_ROWS, chartTabsFor, formatPercent, formatPulls, leaders } from '../../../shared/pulls/format.js';
import { accountName } from '../../../shared/format.js';

const props = defineProps({
    accounts: { type: Array, required: true },
    account: { type: Object, required: true },
    entry: { type: Object, default: null },
    analysis: { type: Object, required: true },
    ownPeriods: { type: Object, required: true },
    bannerIds: { type: Array, default: null },
});

const { getPulls } = usePulls();
const game = usePullGame();

const others = computed(() => props.accounts.filter((account) => account.uid && account.id !== props.account.id));

const { picked: other, pickedId: otherId } = usePicked(others);

const otherEntry = shallowRef(null);
const loading = ref(false);
let request = 0;

watch(
    [() => game.value.name, () => other.value?.uid],
    async ([gameName, uid]) => {
        const current = ++request;

        otherEntry.value = null;

        if (!uid) return;

        loading.value = true;

        try {
            const entry = await getPulls({ gameName, uid });

            if (current === request) otherEntry.value = entry;
        } catch (err) {
            console.error('Failed to load pulls:', err);
        } finally {
            if (current === request) loading.value = false;
        }
    },
    { immediate: true },
);

const otherAnalyzed = computed(() => analyzeFor(game.value.adapter, otherEntry.value, game.value.config));

const periods = computed(() =>
    otherAnalyzed.value.periods.list.length > props.ownPeriods.list.length
        ? otherAnalyzed.value.periods
        : props.ownPeriods,
);

const ownAnalysis = computed(() =>
    periods.value === props.ownPeriods ? props.analysis : analyzeEntry(game.value.adapter, props.entry, periods.value),
);
const otherAnalysis = computed(() =>
    periods.value === otherAnalyzed.value.periods
        ? otherAnalyzed.value.analysis
        : analyzeEntry(game.value.adapter, otherEntry.value, periods.value),
);

const inScope = (pull) => !props.bannerIds || props.bannerIds.includes(pull.bannerId);

const sides = computed(() =>
    [
        { account: props.account, analysis: ownAnalysis.value, cls: 'compare-a' },
        { account: other.value, analysis: otherAnalysis.value, cls: 'compare-b' },
    ].map(({ account, analysis, cls }) => {
        const pulls = analysis.pulls.filter(inScope);

        return { cls, name: accountName(account), banners: analysis.banners, pulls, summary: pullSummary(pulls) };
    }),
);

const emptySides = computed(() => sides.value.filter((side) => !side.pulls.length));
const ready = computed(() => !loading.value && !emptySides.value.length);

const rows = computed(() =>
    SUMMARY_ROWS.map((row) => {
        const values = sides.value.map((side) => side.summary[row.id]);

        if (values.every((value) => value === null)) return null;

        const max = Math.max(...values.map((value) => value ?? 0)) || 1;

        return {
            id: row.id,
            label: row.label ?? game.value.topName,
            text: values.map((value) => (value === null ? '-' : row.format(value))),
            share: values.map((value) => (value ?? 0) / max),
            lead: leaders(row.best ?? 'high', values),
        };
    }).filter(Boolean),
);

const hoveredPull = ref(null);

const trailOptions = computed(() =>
    sides.value[0].banners.filter(
        (banner) =>
            !banner.oneTime &&
            (!props.bannerIds || props.bannerIds.includes(banner.id)) &&
            sides.value.some((side) => side.pulls.some((pull) => pull.bannerId === banner.id)),
    ),
);
const { picked: trailBanner, pickedId: trailBannerId } = usePicked(trailOptions);

const trailSides = computed(() =>
    sides.value.map((side) => ({
        ...side,
        trail: side.pulls.filter((pull) => pull.bannerId === trailBanner.value?.id),
    })),
);

const histograms = computed(() =>
    trailBanner.value?.rule?.hard
        ? trailSides.value.map((side) => pityHistogram(topsOf(side.trail), trailBanner.value.rule))
        : null,
);

const rules = computed(() => rulesOf(sides.value[0].banners));

const luckSides = computed(() =>
    sides.value.map((side) => ({
        name: side.name,
        cls: side.cls,
        pulls: side.pulls,
        points: luckSeries(topsOf(side.pulls), rules.value),
    })),
);

const chartTabs = computed(() =>
    chartTabsFor(
        [
            periods.value.list.length > 1 && 'patch',
            trailBanner.value && 'trail',
            histograms.value?.some((histogram) => histogram.total) && 'histogram',
            luckSides.value.some((side) => side.points.length > 0) && 'luck',
        ],
        periods.value.kind,
    ),
);
const { picked: chartTab, pickedId: chartId } = usePicked(chartTabs);
</script>

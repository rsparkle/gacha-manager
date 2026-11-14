<template>
    <div class="pulls-stats">
        <section v-if="pulls.length" class="stat-strip">
            <div v-for="stat in summary" :key="stat.label" class="stat">
                <strong class="stat-value" :class="stat.tone">{{ stat.value }}</strong>
                <span class="stat-label">{{ stat.label }}</span>
            </div>
        </section>
        <p v-else class="pulls-content-empty">No pulls on the selected banners yet.</p>

        <section class="dash-section">
            <header class="dash-head">
                <h3 class="dash-title">Badges</h3>
            </header>
            <BadgeGrid :badges="badges" />
        </section>

        <template v-if="pulls.length">
            <section v-if="tops.length" class="dash-section">
                <header class="dash-head">
                    <h3 class="dash-title">{{ topName }}</h3>
                    <ul v-if="hasKinds" class="kind-legend">
                        <li v-for="kind in KINDS" :key="kind.id" :class="`kind-${kind.id}`">{{ kind.label }}</li>
                    </ul>
                </header>
                <ul class="top-list">
                    <li
                        v-for="pull in newestTops"
                        :key="pull.id"
                        class="top-item"
                        :class="{ lit: chartHovered !== null && pull.period === chartHovered }"
                        @mouseenter="hovered = pull.period"
                        @mouseleave="hovered = null"
                        @click="emit('open-period', pull.period)"
                    >
                        <PullMedal
                            :pull="pull"
                            :icon-for="iconFor"
                            :size="57"
                            show-pity
                            :rule="rules.get(pull.bannerId)"
                        />
                        <span class="top-item-name">{{ pull.name }}</span>
                    </li>
                </ul>
            </section>

            <section v-if="hasChart" class="dash-section">
                <header class="dash-head">
                    <h3 class="dash-title">Pulls per {{ periods.kind }}</h3>
                    <div class="dash-actions">
                        <button class="pulls-btn" @click="chart?.replay()">Replay</button>
                    </div>
                </header>
                <PatchChart
                    ref="chart"
                    :series="series"
                    :highlight="hovered"
                    :icon-for="iconFor"
                    @hover="onChartHover"
                    @select="emit('open-period', $event)"
                />
            </section>

            <section v-if="trailBanner" class="dash-section">
                <header class="dash-head">
                    <h3 class="dash-title">Pity trail</h3>
                    <div class="dash-actions">
                        <select v-if="trailOptions.length > 1" v-model="trailBannerId" class="pulls-select">
                            <option v-for="option in trailOptions" :key="option.id" :value="option.id">
                                {{ option.label }}
                            </option>
                        </select>
                        <span v-else class="dash-sub">{{ trailBanner.label }}</span>
                    </div>
                </header>
                <PityTrail :pulls="trailPulls" :rule="trailBanner.rule" :icon-for="iconFor" />
            </section>

            <section v-if="luck.length > 1" class="dash-section">
                <header class="dash-head">
                    <h3 class="dash-title">Luck line</h3>
                    <div class="dash-actions luck-summary" :class="luckNow >= 0 ? 'is-ahead' : 'is-behind'">
                        <strong
                            >{{ Math.abs(Math.round(luckNow)) }} pulls
                            {{ luckNow >= 0 ? 'ahead of' : 'behind' }}</strong
                        >
                        average luck
                    </div>
                </header>
                <LuckLine :points="luck" :icon-for="iconFor" />
            </section>

            <div v-if="hasCoin || most.length" class="dash-columns">
                <section v-if="hasCoin" class="dash-section">
                    <header class="dash-head">
                        <h3 class="dash-title">50:50 record</h3>
                        <strong v-if="coin.rate !== null" class="dash-actions coin-rate">
                            {{ (coin.rate * 100).toFixed(1) }}%
                        </strong>
                    </header>
                    <ul class="coin-flips">
                        <li
                            v-for="(won, i) in coin.flips"
                            :key="i"
                            class="coin-flip"
                            :class="{ won }"
                            :title="won ? 'Won' : 'Lost'"
                        />
                    </ul>
                    <p class="coin-totals">
                        <span
                            ><strong>{{ coin.won }}</strong> won</span
                        >
                        <span
                            ><strong>{{ coin.lost }}</strong> lost</span
                        >
                        <span
                            ><strong>{{ coin.guaranteed }}</strong> guaranteed</span
                        >
                    </p>
                </section>

                <section v-if="most.length" class="dash-section">
                    <header class="dash-head">
                        <h3 class="dash-title">Most pulled {{ midName }}</h3>
                        <span class="dash-actions dash-sub">copies</span>
                    </header>
                    <ul class="most-list">
                        <li v-for="item in most" :key="item.name" class="most-item">
                            <span class="most-name">{{ item.name }}</span>
                            <span class="most-bar">
                                <span class="most-fill" :style="{ width: `${(item.count / most[0].count) * 100}%` }" />
                            </span>
                            <strong class="most-count">{{ item.count }}</strong>
                        </li>
                    </ul>
                </section>
            </div>
        </template>

        <section v-if="oddsRows.length" class="dash-section">
            <header class="dash-head">
                <h3 class="dash-title">Next-pull odds</h3>
            </header>
            <table class="odds-table">
                <thead>
                    <tr>
                        <th>Banner</th>
                        <th>Pity</th>
                        <th>Next ten-pull</th>
                        <th>Soft pity in</th>
                        <th>Before soft pity</th>
                        <th>Worst case</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="row in oddsRows" :key="row.banner.id">
                        <td>
                            {{ row.banner.label }}
                            <span v-if="row.banner.guaranteed" class="odds-guaranteed">Guaranteed</span>
                        </td>
                        <td>{{ row.banner.current }} / {{ row.banner.rule.hard }}</td>
                        <td class="is-gold">{{ formatChance(row.odds.nextTen) }}</td>
                        <td>{{ softPityText(row.odds) }}</td>
                        <td class="is-gold">{{ formatChance(row.odds.beforeSoft) }}</td>
                        <td>{{ worstText(row.odds) }}</td>
                    </tr>
                </tbody>
            </table>
        </section>
    </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import BadgeGrid from './BadgeGrid.vue';
import PullMedal from './PullMedal.vue';
import PatchChart from './PatchChart.vue';
import PityTrail from './PityTrail.vue';
import LuckLine from './LuckLine.vue';
import { coinRecord, luckSeries, mostPulled, periodSeries } from '../../../shared/pulls/insights.js';
import { earnBadges } from '../../../shared/pulls/badges.js';
import { bannerOdds, formatChance, softPityText, worstCaseText } from '../../../shared/pulls/odds.js';
import { averagePity } from '../../../shared/pulls/pity.js';

const props = defineProps({
    pulls: { type: Array, required: true },
    allPulls: { type: Array, required: true },
    banners: { type: Array, required: true },
    activeBanners: { type: Array, required: true },
    periods: { type: Object, required: true },
    iconFor: { type: Function, default: () => null },
    perPull: { type: Number, default: null },
    currency: { type: String, default: '' },
    topName: { type: String, default: '5★' },
    midName: { type: String, default: '4★' },
});

const emit = defineEmits(['open-period']);

const KINDS = [
    { id: 'won', label: 'Won' },
    { id: 'lost', label: 'Lost' },
    { id: 'guaranteed', label: 'Guaranteed' },
    { id: 'other', label: 'Other banners' },
];

const chart = ref(null);
const hovered = ref(null);
const chartHovered = ref(null);

const onChartHover = (index) => {
    hovered.value = index;
    chartHovered.value = index;
};
const trailBannerId = ref(null);

const tops = computed(() => props.pulls.filter((pull) => pull.rank === 'top'));
const mids = computed(() => props.pulls.filter((pull) => pull.rank === 'mid'));
const newestTops = computed(() => [...tops.value].reverse());
const hasKinds = computed(() => tops.value.some((pull) => pull.kind !== 'other'));

const rules = computed(() => new Map(props.banners.map((banner) => [banner.id, banner.rule])));

const hasChart = computed(() => props.periods.list.length > 1);
const series = computed(() => periodSeries(props.pulls, props.periods.list));

const badges = computed(() =>
    earnBadges({ pulls: props.allPulls, banners: props.banners, periods: props.periods, topLabel: props.topName }),
);

const trailOptions = computed(() => props.activeBanners.filter((banner) => banner.total > 0 && !banner.oneTime));
const trailBanner = computed(
    () => trailOptions.value.find((banner) => banner.id === trailBannerId.value) ?? trailOptions.value[0] ?? null,
);
const trailPulls = computed(() => props.pulls.filter((pull) => pull.bannerId === trailBanner.value?.id));

const luck = computed(() => luckSeries(tops.value, rules.value));
const luckNow = computed(() => luck.value.at(-1)?.value ?? 0);

const coin = computed(() => coinRecord(tops.value));
const hasCoin = computed(() => coin.value.flips.length > 0 || coin.value.guaranteed > 0);

const most = computed(() => mostPulled(props.pulls));

const oddsRows = computed(() =>
    props.banners
        .filter((banner) => banner.rule?.hard && !banner.oneTime)
        .map((banner) => ({ banner, odds: bannerOdds(banner.rule, banner.current, props.perPull) })),
);

const worstText = (odds) => worstCaseText(odds, props.currency);

const summary = computed(() => {
    const topAvg = averagePity(tops.value);
    const midAvg = averagePity(mids.value);

    return [
        { label: 'pulls', value: props.pulls.length.toLocaleString('en') },
        { label: props.topName, value: tops.value.length, tone: 'is-gold' },
        { label: `avg ${props.topName} pity`, value: topAvg === null ? '-' : Math.round(topAvg) },
        { label: props.midName, value: mids.value.length, tone: 'is-purple' },
        { label: `avg ${props.midName} pity`, value: midAvg === null ? '-' : midAvg.toFixed(1) },
        coin.value.rate !== null && { label: '50:50 won', value: `${(coin.value.rate * 100).toFixed(1)}%` },
    ].filter(Boolean);
});
</script>

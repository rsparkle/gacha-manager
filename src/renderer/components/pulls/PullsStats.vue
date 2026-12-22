<template>
    <div class="pulls-stats">
        <section class="dash-section">
            <header class="dash-head badge-head">
                <BadgeGrid :badges="badges" />
                <span class="badge-help">
                    <BadgeGuide :groups="guide" />
                </span>
            </header>
        </section>

        <PullsEmpty v-if="!pulls.length">No pulls on the selected banners yet</PullsEmpty>

        <template v-if="pulls.length">
            <section class="dash-section">
                <header class="dash-head">
                    <h3 class="dash-title">{{ game.topName }}</h3>
                    <button
                        v-if="hasLosses"
                        type="button"
                        class="chart-tab top-merge"
                        :class="{ active: merged }"
                        :aria-pressed="merged"
                        :title="`Group each loss with the ${game.topName} that ended it`"
                        @click="toggleMerge"
                    >
                        Merge
                    </button>
                    <DashStats :stats="summary" />
                    <ul v-if="hasKinds" class="kind-legend">
                        <li v-for="kind in legend" :key="kind.id" :class="`kind-${kind.id}`">{{ kind.label }}</li>
                    </ul>
                </header>
                <ul v-if="tops.length" ref="topList" class="top-list">
                    <li
                        v-for="item in shownTops"
                        :key="item.pull.id"
                        class="top-item"
                        :class="{ lit: isLit(item) }"
                        :title="item.title"
                        @mouseenter="hoverTop(item.pull)"
                        @mouseleave="hoverTop(null)"
                        @click="emit('open-pull', item.pull.id)"
                    >
                        <span class="top-avatar">
                            <PullAvatar
                                class="top-main"
                                :pull="item.display"
                                :size="64"
                                show-pity
                                :rule="rules.get(item.pull.bannerId)"
                                :titled="!item.title"
                            />
                            <PullAvatar
                                v-for="(loss, lossIndex) in item.losses"
                                :key="loss.id"
                                class="top-loss"
                                :pull="loss"
                                :size="26"
                                :titled="false"
                                :style="{ '--loss-index': lossIndex }"
                            />
                        </span>
                        <span class="top-item-name">{{ item.pull.name }}</span>
                    </li>
                </ul>
                <button
                    v-if="newestTops.length > topLimit"
                    class="pulls-btn top-list-more"
                    @click="topsExpanded = !topsExpanded"
                >
                    {{ topsExpanded ? 'Show less' : `Show ${newestTops.length - topLimit} more` }}
                </button>
            </section>

            <section v-if="chartTab" class="dash-section">
                <header class="dash-head">
                    <ChartTabs
                        v-if="chartTabs.length > 1"
                        :tabs="chartTabs"
                        :active="chartTab.id"
                        @select="selectChart"
                    />
                    <h3 v-else class="dash-title">{{ chartTab.label }}</h3>

                    <div v-if="chartTab.id === 'trail' || chartTab.id === 'histogram'" class="dash-actions">
                        <DashStats v-if="chartTab.id === 'histogram' && softStats" :stats="softStats" />
                        <BannerSelect v-model="trailBannerId" :banners="trailOptions" />
                    </div>
                    <div
                        v-else-if="chartTab.id === 'luck'"
                        class="dash-actions"
                        :class="{ 'has-sticker': luckSticker }"
                    >
                        <img v-if="luckSticker" :src="luckSticker" class="luck-sticker" alt="" />
                        <DashStats :stats="luckStats" />
                        <LuckGuide :banners="banners" />
                    </div>
                </header>

                <KeepAlive include="PullPlanner">
                    <PatchChart
                        v-if="chartTab.id === 'patch'"
                        :series="series"
                        :highlight="periodHighlight"
                        @hover="hoveredPeriod = $event"
                        @select="emit('open-period', $event)"
                    />
                    <PityTrail
                        v-else-if="chartTab.id === 'trail'"
                        :key="trailBanner.id"
                        :pulls="trailPulls"
                        :rule="trailBanner.rule"
                        :highlight="hoveredPull"
                        @hover="hoveredPull = $event"
                    />
                    <PityHistogram
                        v-else-if="chartTab.id === 'histogram'"
                        :histogram="histogram"
                        :highlight="hoveredPull"
                        @hover="hoveredPull = $event"
                    />
                    <LuckLine
                        v-else-if="chartTab.id === 'luck'"
                        :points="luck"
                        :highlight="hoveredPull"
                        @hover="hoveredPull = $event"
                    />
                    <PullSavings v-else-if="chartTab.id === 'savings'" :account="account" />
                    <PullPlanner
                        v-else
                        :banners="plannerBanners"
                        :active-banners="activePlannerBanners"
                        :account="account"
                    />
                </KeepAlive>
            </section>

            <div v-if="hasCoin || most.length || cosmetics.length" class="dash-columns">
                <section v-if="hasCoin" ref="coinSection" class="dash-section">
                    <header class="dash-head">
                        <h3 class="dash-title">50:50 record</h3>
                    </header>
                    <div class="coin-record" :style="{ width: coinWidth }">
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
                            <strong v-if="coin.rate !== null" class="coin-rate">
                                {{ (coin.rate * 100).toFixed(1) }}%
                            </strong>
                            <span class="coin-counts">
                                <span
                                    ><strong>{{ coin.won }}</strong> won</span
                                >
                                <span
                                    ><strong>{{ coin.lost }}</strong> lost</span
                                >
                            </span>
                        </p>
                    </div>
                </section>

                <section v-if="cosmetics.length" class="dash-section">
                    <header class="dash-head">
                        <h3 class="dash-title">Cosmetics</h3>
                    </header>
                    <ul class="most-list">
                        <li v-for="owner in cosmetics" :key="owner.id" class="most-item cosmetic-item">
                            <span class="most-name">{{ owner.name }}</span>
                            <span class="cosmetic-slots">
                                <span
                                    v-for="slot in owner.slots"
                                    :key="slot.id"
                                    class="cosmetic-slot"
                                    :class="{ owned: slot.count > 0 }"
                                    :title="slot.names.join(', ') || `No ${slot.label.toLowerCase()} yet`"
                                >
                                    {{ slot.label }}<template v-if="slot.count > 1"> x{{ slot.count }}</template>
                                </span>
                            </span>
                        </li>
                    </ul>
                </section>

                <section v-if="most.length" class="dash-section">
                    <header class="dash-head">
                        <h3 class="dash-title">Most pulled {{ game.midName }}</h3>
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
    </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import PullsEmpty from './PullsEmpty.vue';
import BadgeGrid from './BadgeGrid.vue';
import BadgeGuide from './BadgeGuide.vue';
import BannerSelect from './BannerSelect.vue';
import ChartTabs from './ChartTabs.vue';
import DashStats from './DashStats.vue';
import PullAvatar from './PullAvatar.vue';
import PatchChart from './PatchChart.vue';
import PityTrail from './PityTrail.vue';
import PityHistogram from './PityHistogram.vue';
import LuckLine from './LuckLine.vue';
import LuckGuide from './LuckGuide.vue';
import PullPlanner from './PullPlanner.vue';
import PullSavings from './PullSavings.vue';
import {
    coinRecord,
    mergeLosses,
    cosmeticCollection,
    luckSeries,
    mostPulled,
    periodSeries,
    pityHistogram,
    pullSummary,
    rulesOf,
    topsOf,
} from '../../../shared/pulls/insights.js';
import { SUMMARY_ROWS, chartTabsFor, formatPercent, luckPhrase } from '../../../shared/pulls/format.js';
import { badgeGuide, earnBadges } from '../../../shared/pulls/badges.js';
import { isLimited } from '../../../shared/pulls/banners.js';
import { useSettings } from '../../composables/useSettings.js';
import { themeAsset } from '../../themes.js';
import { useElementWidth } from '../../composables/useElementWidth.js';
import { usePicked } from '../../composables/usePicked.js';
import { usePullGame } from '../../composables/usePullGame.js';

const props = defineProps({
    pulls: { type: Array, required: true },
    allPulls: { type: Array, required: true },
    banners: { type: Array, required: true },
    activeBanners: { type: Array, required: true },
    periods: { type: Object, required: true },
    account: { type: Object, required: true },
});

const emit = defineEmits(['open-period', 'open-pull']);

const { settings, saveSettings } = useSettings();
const game = usePullGame();

const KINDS = [
    { id: 'won', label: 'Won' },
    { id: 'lost', label: 'Lost' },
    { id: 'guaranteed', label: 'Guaranteed' },
    { id: 'featured', label: 'No 50:50' },
    { id: 'other', label: 'Other banners' },
];

const hoveredPull = ref(null);
const hoveredPeriod = ref(null);

const periodHighlight = computed(
    () => hoveredPeriod.value ?? props.pulls.find((pull) => pull.id === hoveredPull.value)?.period ?? null,
);

const isLit = ({ pull, losses }) =>
    [pull, ...losses].some((part) => part.id === hoveredPull.value) ||
    (hoveredPeriod.value !== null && pull.period === hoveredPeriod.value);

const hoverTop = (pull) => {
    hoveredPull.value = pull?.id ?? null;
};

const tops = computed(() => topsOf(props.pulls));

const hasLosses = computed(() => tops.value.some((pull) => pull.kind === 'lost'));
const merged = computed(() => Boolean(settings.value.pullsMerge) && hasLosses.value);

const toggleMerge = () => {
    settings.value.pullsMerge = !merged.value;
    saveSettings(true);
};

const mergedTitle = ({ pull, losses, pity }) =>
    [
        pull.name,
        losses[0].keepsPity
            ? `pity ${pity}, lost at ${losses.map((loss) => loss.pity).join(', ')}`
            : `pity ${[...losses, pull].map((part) => part.pity).join(' + ')} = ${pity}`,
        pull.time.slice(0, 10),
    ].join(' · ');

const topItems = computed(() =>
    (merged.value ? mergeLosses(tops.value) : tops.value.map((pull) => ({ pull, losses: [], pity: pull.pity }))).map(
        (item) =>
            item.losses.length
                ? { ...item, display: { ...item.pull, pity: item.pity }, title: mergedTitle(item) }
                : { ...item, display: item.pull, title: null },
    ),
);
const newestTops = computed(() => [...topItems.value].reverse());

const TOP_ROWS = 5;
const TOP_MIN_WIDTH = 88;
const TOP_GAP = 6;

const topList = ref(null);
const topListWidth = useElementWidth(topList);
const topsExpanded = ref(false);
const topCols = computed(() => Math.max(1, Math.floor((topListWidth.value + TOP_GAP) / (TOP_MIN_WIDTH + TOP_GAP))));
const topLimit = computed(() => topCols.value * TOP_ROWS);
const shownTops = computed(() => (topsExpanded.value ? newestTops.value : newestTops.value.slice(0, topLimit.value)));
const hasKinds = computed(() => tops.value.some((pull) => pull.kind !== 'other'));
const legend = computed(() => KINDS.filter((kind) => tops.value.some((pull) => pull.kind === kind.id)));

const rules = computed(() => rulesOf(props.banners));

const hasChart = computed(() => props.periods.list.length > 1);
const series = computed(() => periodSeries(props.pulls, props.periods));

const badgeOptions = computed(() => ({
    banners: props.banners,
    periods: props.periods,
    topLabel: game.value.topName,
    cosmeticOf: game.value.adapter.cosmeticOf,
    titles: game.value.adapter.badgeTitles,
}));
const badges = computed(() => earnBadges({ ...badgeOptions.value, pulls: props.allPulls }));
const guide = computed(() => badgeGuide(badgeOptions.value));

const cosmetics = computed(() => cosmeticCollection(game.value.adapter, props.pulls, props.allPulls));

const trailOptions = computed(() => props.activeBanners.filter((banner) => banner.total > 0 && !banner.oneTime));
const { picked: trailBanner, pickedId: trailBannerId } = usePicked(trailOptions);
const trailPulls = computed(() => props.pulls.filter((pull) => pull.bannerId === trailBanner.value?.id));

const histogram = computed(() =>
    trailBanner.value?.rule?.hard ? pityHistogram(topsOf(trailPulls.value), trailBanner.value.rule) : null,
);

const softStats = computed(() => {
    const soft = histogram.value?.soft;

    return soft
        ? [
              { label: 'in soft pity', value: formatPercent(soft.share) },
              { label: 'expected', value: formatPercent(soft.expected) },
          ]
        : null;
});

const luck = computed(() => luckSeries(tops.value, rules.value));

const luckStats = computed(() => {
    const now = luck.value.at(-1)?.value ?? 0;

    return [{ label: luckPhrase(now), value: Math.abs(Math.round(now)) }];
});

const luckSticker = computed(() => {
    const now = Math.round(luck.value.at(-1)?.value ?? 0);

    if (!now) return null;

    return themeAsset(settings.value.theme, now > 0 ? 'notification_success' : 'notification_error');
});

const plannable = (banner) => isLimited(banner) && Boolean(banner.rule?.hard);
const plannerBanners = computed(() => props.banners.filter(plannable));
const activePlannerBanners = computed(() => props.activeBanners.filter(plannable));

const chartTabs = computed(() =>
    chartTabsFor(
        [
            hasChart.value && 'patch',
            trailBanner.value && 'trail',
            histogram.value && 'histogram',
            luck.value.length > 0 && 'luck',
            plannerBanners.value.length > 0 && 'planner',
            game.value.adapter.currency && 'savings',
        ],
        props.periods.kind,
    ),
);
const chartTab = computed(
    () => chartTabs.value.find((tab) => tab.id === settings.value.pullsChart) ?? chartTabs.value[0] ?? null,
);

const selectChart = (id) => {
    if (settings.value.pullsChart === id) return;
    hoveredPeriod.value = null;
    hoveredPull.value = null;
    settings.value.pullsChart = id;
    saveSettings(true);
};

const coin = computed(() => coinRecord(tops.value));
const hasCoin = computed(() => coin.value.flips.length > 0);

const COIN_SIZE = 14;
const COIN_GAP = 6;
const coinSection = ref(null);
const coinSectionWidth = useElementWidth(coinSection);
const coinWidth = computed(() => {
    const count = coin.value.flips.length;

    if (!count || !coinSectionWidth.value) return null;

    const perRow = Math.max(1, Math.floor((coinSectionWidth.value + COIN_GAP) / (COIN_SIZE + COIN_GAP)));

    return `${Math.min(count, perRow) * (COIN_SIZE + COIN_GAP) - COIN_GAP}px`;
});

const most = computed(() => mostPulled(props.pulls));

const summary = computed(() => {
    const stats = pullSummary(props.pulls);

    return SUMMARY_ROWS.filter((row) => stats[row.id] !== null).map((row) => ({
        label: row.label ?? game.value.topName,
        value: row.format(stats[row.id]),
    }));
});
</script>

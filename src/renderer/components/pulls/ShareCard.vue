<template>
    <section ref="root" class="dash-section share-panel">
        <header class="dash-head">
            <h3 class="dash-title">Share card</h3>
            <select
                v-if="chartOptions.length > 1"
                v-model="chartId"
                class="pulls-select share-chart-select"
                aria-label="Chart on the card"
            >
                <option v-for="option in chartOptions" :key="option.id" :value="option.id">
                    {{ option.label }}
                </option>
            </select>
            <select v-model="luckyPity" class="pulls-select" aria-label="Highest pity shown on the card">
                <option v-for="pity in LUCKY_PITIES" :key="pity" :value="pity">Pity ≤ {{ pity }}</option>
            </select>
            <div v-if="sticker" class="share-sticker-slot">
                <label class="share-sticker-toggle">
                    <input v-model="showSticker" type="checkbox" />
                    Sticker?
                </label>
            </div>
            <div class="dash-actions">
                <ExportMenu :disabled="busy" @copy="copyImage" @save="saveImage" />
            </div>
        </header>

        <canvas ref="canvas" class="share-canvas" />
    </section>
</template>

<script setup>
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import ExportMenu from './ExportMenu.vue';
import { useSettings } from '../../composables/useSettings.js';
import { useImageExport } from '../../composables/useImageExport.js';
import { usePullGame } from '../../composables/usePullGame.js';
import { useIconCache } from '../../composables/useIconCache.js';
import { drawShareCard } from '../../lib/shareCard.js';
import { flipAssets } from '../../lib/flipMotifs.js';
import { themeColors } from '../../lib/themeColors.js';
import {
    coinRecord,
    isFlip,
    luckSeries,
    periodSeries,
    pityHistogram,
    rulesOf,
    topsOf,
} from '../../../shared/pulls/insights.js';
import { chartTabsFor, formatMonth, luckSummary } from '../../../shared/pulls/format.js';
import { averagePity } from '../../../shared/pulls/pity.js';
import { pityCurveKey } from '../../../shared/pulls/banners.js';
import { themeAsset } from '../../themes.js';

const props = defineProps({
    pulls: { type: Array, required: true },
    banners: { type: Array, default: () => [] },
    periods: { type: Object, required: true },
    scopeLabel: { type: String, default: null },
    accountLabel: { type: String, default: '' },
    fileName: { type: String, default: 'pulls.png' },
});

const LUCKY_PITIES = [10, 20, 30, 40, 50];
const LUCKY_MAX = 7;

const { settings, saveSettings } = useSettings();
const game = usePullGame();

const root = ref(null);
const canvas = ref(null);
const chartId = ref('patch');
const luckyPity = computed({
    get: () => (LUCKY_PITIES.includes(settings.value.shareCardPity) ? settings.value.shareCardPity : 30),
    set: (pity) => {
        settings.value.shareCardPity = pity;
        saveSettings(true);
    },
});
const showSticker = ref(true);
const sticker = shallowRef(null);
const motifImages = shallowRef({});

const loadImage = (url) =>
    new Promise((resolve) => {
        const image = new Image();

        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = url;
    });

watch(
    () => settings.value.theme,
    async (theme) => {
        sticker.value = null;
        motifImages.value = {};

        const names = flipAssets(theme);
        const [stickerImage, ...images] = await Promise.all([
            theme ? loadImage(themeAsset(theme, 'tasks_completed')) : null,
            ...names.map((name) => loadImage(themeAsset(theme, name))),
        ]);

        if (settings.value.theme !== theme) return;

        sticker.value = stickerImage;
        motifImages.value = Object.fromEntries(names.map((name, i) => [name, images[i]]).filter(([, image]) => image));
    },
    { immediate: true },
);

const tops = computed(() => topsOf(props.pulls));
const rules = computed(() => rulesOf(props.banners));

const luckyOrder = computed(() =>
    tops.value
        .filter((pull) => pull.pity && pull.kind !== 'lost')
        .sort((a, b) => a.pity - b.pity || a.time.localeCompare(b.time)),
);

const histogramRule = computed(() => {
    const used = new Set(tops.value.map((pull) => pull.bannerId));

    return props.banners
        .filter((banner) => used.has(banner.id) && banner.rule?.hard)
        .map((banner) => banner.rule)
        .reduce((widest, rule) => (!widest || rule.hard > widest.hard ? rule : widest), null);
});

const luck = computed(() => luckSeries(tops.value, rules.value));

const chartOptions = computed(() =>
    chartTabsFor(['patch', histogramRule.value && 'histogram', luck.value.length > 1 && 'luck'], props.periods.kind),
);

const chart = computed(() => {
    const option = chartOptions.value.find((item) => item.id === chartId.value) ?? chartOptions.value[0];

    if (option.id === 'histogram') {
        const { buckets } = pityHistogram(tops.value, histogramRule.value);

        return {
            kind: 'histogram',
            label: option.label,
            values: buckets.map((bucket) => ({ from: bucket.from, count: bucket.pulls.length })),
        };
    }

    if (option.id === 'luck') {
        const now = Math.round(luck.value.at(-1).value);

        return {
            kind: 'luck',
            label: `${option.label} · ${luckSummary(now)}`,
            values: luck.value.map((point) => point.value),
            start: formatMonth(luck.value[0].pull.time),
            end: formatMonth(luck.value.at(-1).pull.time),
        };
    }

    const series = periodSeries(props.pulls, props.periods, props.pulls[0]?.period ?? 0);

    return {
        kind: 'patch',
        label: option.label,
        values: series.map((point) => point.count),
        start: series[0]?.label,
        end: series.at(-1)?.label,
    };
});

const soloRateUp = computed(() => {
    const ids = new Set(props.pulls.map((pull) => pull.bannerId));
    const rateUp = ids.size === 1 ? props.banners.find((banner) => ids.has(banner.id))?.rule?.rateUp : null;
    const flips = rateUp ? tops.value.filter(isFlip) : [];

    if (!flips.length) return null;

    const won = flips.filter((pull) => pull.kind === 'won').length;

    return { value: `${((won / flips.length) * 100).toFixed(1)}%`, label: `${rateUp} won` };
});

const card = computed(() => {
    const coin = coinRecord(tops.value);
    const luckiest = luckyOrder.value[0] ?? null;
    const avgPity = averagePity(tops.value);
    const samePity = new Set(tops.value.map((pull) => pityCurveKey(rules.value.get(pull.bannerId)))).size <= 1;
    const first = props.pulls[0];
    const last = props.pulls.at(-1);
    const lucky = luckyOrder.value
        .filter((pull) => pull.pity <= luckyPity.value)
        .slice(0, LUCKY_MAX)
        .map((pull) => ({ name: String(pull.name), pity: pull.pity, icon: game.value.iconFor(pull) }));

    return {
        title: `My ${game.value.adapter.pullNoun}`,
        subtitle: [
            game.value.name,
            props.accountLabel,
            first && `${formatMonth(first.time)} – ${formatMonth(last.time)}`,
        ]
            .filter(Boolean)
            .join(' · '),
        scope: props.scopeLabel,
        topCount: tops.value.length,
        topNoun: game.value.topPlural,
        stats: [
            { value: props.pulls.length.toLocaleString('en'), label: 'pulls' },
            samePity && { value: avgPity === null ? '-' : Math.round(avgPity), label: 'avg pity' },
            soloRateUp.value ??
                (coin.rate !== null && { value: `${(coin.rate * 100).toFixed(1)}%`, label: '50:50 won' }),
            { value: luckiest ? `Pity ${luckiest.pity}` : '-', label: 'luckiest pull' },
        ].filter(Boolean),
        lucky,
        chart: chart.value,
        flips: coin.flips,
    };
});

const COLORS = {
    bg: '--bg',
    panel: '--panel',
    border: '--border',
    text: '--text',
    muted: '--muted2',
    accent: '--accent',
    top: '--rank-top',
    won: '--kind-won',
    lost: '--kind-lost',
    dim: '--muted',
    done: '--done',
    glow: '--accent-glow',
    stem: '--stem',
    slash: '--slash',
    water: '--water-light',
};

const draw = () => {
    if (!canvas.value || !root.value) return;

    const lucky = card.value.lucky.map((pull) => ({ ...pull, image: icons.get(pull.icon) }));

    return drawShareCard(
        canvas.value,
        {
            ...card.value,
            lucky,
            sticker: showSticker.value ? sticker.value : null,
            motif: { theme: settings.value.theme, images: motifImages.value },
        },
        themeColors(root.value, COLORS),
    );
};

const icons = useIconCache(() => requestAnimationFrame(draw));

const { busy, copyImage, saveImage } = useImageExport({
    render: async () => {
        await draw();

        return canvas.value;
    },
    fileName: () => props.fileName,
});

onMounted(draw);

watch([card, () => settings.value.theme, sticker, showSticker, motifImages], () => requestAnimationFrame(draw));
</script>

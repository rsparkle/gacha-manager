<template>
    <section ref="root" class="dash-section share-panel">
        <header class="dash-head">
            <h3 class="dash-title">Share card</h3>
        </header>

        <div class="share-body">
            <canvas ref="canvas" class="share-canvas" />

            <div class="share-actions">
                <button class="pulls-btn share-btn" :disabled="busy" @click="copyImage">Copy image</button>
                <button class="pulls-btn share-btn" :disabled="busy" @click="saveImage">Save as PNG</button>
            </div>
        </div>
    </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import platform from '#platform';
import { useSettings } from '../../composables/useSettings.js';
import { useNotification } from '../../composables/useNotification.js';
import { canvasBlob, drawShareCard } from '../../lib/shareCard.js';
import { coinRecord, dateOf, periodSeries } from '../../../shared/pulls/insights.js';
import { averagePity } from '../../../shared/pulls/pity.js';

const props = defineProps({
    pulls: { type: Array, required: true },
    periods: { type: Object, required: true },
    scopeLabel: { type: String, default: null },
    gameName: { type: String, required: true },
    accountLabel: { type: String, default: '' },
    pullNoun: { type: String, default: 'pulls' },
    topPlural: { type: String, default: 'five-stars' },
    midName: { type: String, default: '4★' },
    fileName: { type: String, default: 'pulls.png' },
});

const MEDALS = 12;

const { settings } = useSettings();
const { createNotification } = useNotification();

const root = ref(null);
const canvas = ref(null);
const busy = ref(false);

const monthOf = (time) =>
    new Date(`${dateOf(time)}T00:00:00Z`).toLocaleDateString('en', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    });

const card = computed(() => {
    const tops = props.pulls.filter((pull) => pull.rank === 'top');
    const coin = coinRecord(tops);
    const luckiest = tops.reduce((best, pull) => (!best || pull.pity < best.pity ? pull : best), null);
    const avgPity = averagePity(tops);
    const first = props.pulls[0];
    const last = props.pulls.at(-1);
    const newest = [...tops].reverse().slice(0, MEDALS);

    return {
        title: `${props.accountLabel ? `${props.accountLabel}'s` : 'My'} ${props.pullNoun}`,
        subtitle: [props.gameName, props.scopeLabel, first && `${monthOf(first.time)} – ${monthOf(last.time)}`]
            .filter(Boolean)
            .join(' · '),
        topCount: tops.length,
        topNoun: props.topPlural,
        stats: [
            { value: props.pulls.length.toLocaleString('en'), label: 'pulls' },
            { value: avgPity === null ? '-' : Math.round(avgPity), label: 'avg pity' },
            coin.rate === null
                ? { value: props.pulls.filter((pull) => pull.rank === 'mid').length, label: `${props.midName} pulls` }
                : { value: `${(coin.rate * 100).toFixed(1)}%`, label: '50:50 won' },
            { value: luckiest ? `Pity ${luckiest.pity}` : '-', label: 'luckiest pull' },
        ],
        medals: newest.map((pull) => ({ text: String(pull.name).slice(0, 2), kind: pull.kind })),
        extra: tops.length - newest.length,
        spark: periodSeries(props.pulls, props.periods.list).map((point) => point.count),
        flips: coin.flips,
    };
});

const colors = () => {
    const style = getComputedStyle(root.value);
    const read = (name) => style.getPropertyValue(name).trim();

    return {
        bg: read('--bg'),
        panel: read('--panel'),
        border: read('--border'),
        text: read('--text'),
        muted: read('--muted2'),
        accent: read('--accent'),
        kinds: {
            won: read('--kind-won'),
            lost: read('--kind-lost'),
            guaranteed: read('--kind-guaranteed'),
            other: read('--kind-other'),
        },
    };
};

const draw = () => {
    if (canvas.value && root.value) return drawShareCard(canvas.value, card.value, colors());
};

const run = async (action, success) => {
    busy.value = true;

    try {
        await draw();

        if (await action(await canvasBlob(canvas.value))) createNotification('success', success, 1500);
    } catch (err) {
        createNotification('error', `Error: ${err.message}`, 2500);
    } finally {
        busy.value = false;
    }
};

const copyImage = () =>
    run(async (blob) => {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);

        return true;
    }, 'Image copied!');

const saveImage = () =>
    run(
        async (blob) =>
            platform.pulls.saveImage({ fileName: props.fileName, bytes: new Uint8Array(await blob.arrayBuffer()) }),
        'Image saved!',
    );

onMounted(draw);

watch([card, () => settings.value.theme], () => requestAnimationFrame(draw));
</script>

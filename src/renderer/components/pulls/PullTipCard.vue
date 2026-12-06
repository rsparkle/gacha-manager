<template>
    <div class="galaxy-tip-head">
        <PullAvatar :pull="pull" :size="size" :titled="false" />
        <div class="galaxy-tip-title">
            <strong>{{ pull.name }}</strong>
            <small v-if="subtitle">{{ subtitle }}</small>
        </div>
    </div>
    <dl class="galaxy-tip-rows">
        <template v-for="row in rows" :key="row.label">
            <dt>{{ row.label }}</dt>
            <dd :class="row.kind && `kind-${row.kind}`">{{ row.value }}</dd>
        </template>
    </dl>
</template>

<script setup>
import { computed } from 'vue';
import PullAvatar from './PullAvatar.vue';
import { isFlip, isTop } from '../../../shared/pulls/insights.js';
import { usePullGame } from '../../composables/usePullGame.js';

const props = defineProps({
    pull: { type: Object, required: true },
    size: { type: Number, default: 40 },
    tags: { type: Array, default: () => [] },
    extraRows: { type: Array, default: () => [] },
});

const RESULTS = {
    won: 'Won',
    lost: 'Lost',
    guaranteed: 'Guaranteed',
    featured: 'No 50:50',
    other: 'Other banner',
};

const game = usePullGame();

const subtitle = computed(() => {
    const { pull } = props;
    const rank = isTop(pull) ? game.value.topName : pull.rank === 'mid' ? game.value.midName : null;

    return [rank, ...props.tags].filter(Boolean).join(' · ');
});

const rows = computed(() => {
    const { pull } = props;
    const list = [];

    if (isTop(pull)) {
        const result = RESULTS[pull.kind] ?? RESULTS.other;

        list.push(
            {
                label: 'Result',
                value: pull.rateUp && isFlip(pull) ? `${result} ${pull.rateUp}` : result,
                kind: pull.kind ?? 'other',
            },
            { label: 'Pity', value: pull.pity },
        );
    } else if (pull.pity) {
        list.push({ label: `${game.value.midName} pity`, value: pull.pity });
    }

    return [...list, ...props.extraRows];
});
</script>

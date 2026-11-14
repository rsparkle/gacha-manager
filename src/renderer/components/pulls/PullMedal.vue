<template>
    <span
        class="medal"
        :class="`kind-${pull.kind ?? pull.rank ?? 'none'}`"
        :style="{ '--size': `${size}px` }"
        :title="title"
    >
        <ItemIcon :file="iconFor(pull)" :alt="pull.name">{{ initials }}</ItemIcon>
        <span v-if="showPity && pull.pity" class="medal-pity" :class="tier">{{ pull.pity }}</span>
    </span>
</template>

<script setup>
import { computed } from 'vue';
import ItemIcon from './ItemIcon.vue';
import { pityTier } from '../../../shared/pulls/pity.js';

const props = defineProps({
    pull: { type: Object, required: true },
    iconFor: { type: Function, default: () => null },
    size: { type: Number, default: 40 },
    showPity: { type: Boolean, default: false },
    rule: { type: Object, default: null },
});

const initials = computed(() => String(props.pull.name ?? '?').slice(0, 2));

const tier = computed(() => (props.rule?.hard ? pityTier(props.pull.pity, props.rule) : null));

const title = computed(() =>
    [props.pull.name, props.pull.pity && `pity ${props.pull.pity}`, props.pull.time?.slice(0, 10)]
        .filter(Boolean)
        .join(' · '),
);
</script>

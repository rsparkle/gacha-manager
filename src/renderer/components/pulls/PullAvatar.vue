<template>
    <span
        class="avatar"
        :class="`kind-${pull.kind ?? pull.rank ?? 'none'}`"
        :style="{ '--size': `${size}px` }"
        :title="titled ? title : null"
    >
        <ItemIcon :file="game.iconFor(pull)" :alt="pull.name">{{ initials }}</ItemIcon>
        <span v-if="showPity && pull.pity" class="avatar-pity" :class="tier">{{ pull.pity }}</span>
    </span>
</template>

<script setup>
import { computed } from 'vue';
import ItemIcon from './ItemIcon.vue';
import { usePullGame } from '../../composables/usePullGame.js';
import { pityTier } from '../../../shared/pulls/pity.js';
import { itemInitials } from '../../../shared/pulls/items.js';

const props = defineProps({
    pull: { type: Object, required: true },
    size: { type: Number, default: 40 },
    showPity: { type: Boolean, default: false },
    rule: { type: Object, default: null },
    titled: { type: Boolean, default: true },
});

const game = usePullGame();

const initials = computed(() => itemInitials(props.pull.name));

const tier = computed(() => (props.rule?.hard ? pityTier(props.pull.pity, props.rule) : null));

const title = computed(() =>
    [props.pull.name, props.pull.pity && `pity ${props.pull.pity}`, props.pull.time?.slice(0, 10)]
        .filter(Boolean)
        .join(' · '),
);
</script>

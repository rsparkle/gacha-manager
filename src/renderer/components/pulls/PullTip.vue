<template>
    <Teleport to="body">
        <div v-if="tip" class="galaxy-tip" :style="style" role="tooltip">
            <PullTipCard :pull="tip.pull" :size="55" :extra-rows="dateRow" />
        </div>
    </Teleport>
</template>

<script setup>
import { computed } from 'vue';
import PullTipCard from './PullTipCard.vue';

const props = defineProps({
    tip: { type: Object, default: null },
});

const EDGE = 150;
const ROOM = 170;
const GAP = 8;

const dateRow = computed(() => {
    const { time } = props.tip.pull;

    return time ? [{ label: 'Date', value: time.slice(0, 16) }] : [];
});

const style = computed(() => {
    const { rect } = props.tip;
    const x = rect.left + rect.width / 2;
    const below = rect.top < ROOM;
    const shift = x < EDGE ? '0%' : x > window.innerWidth - EDGE ? '-100%' : '-50%';

    return {
        left: `${x}px`,
        top: `${below ? rect.bottom + GAP : rect.top - GAP}px`,
        transform: `translate(${shift}, ${below ? '0' : '-100%'})`,
    };
});
</script>

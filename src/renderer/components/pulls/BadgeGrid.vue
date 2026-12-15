<template>
    <ul ref="el" class="badge-grid" :class="fadeClass" @scroll="onScroll" @wheel="onWheel">
        <li
            v-for="badge in sorted"
            :key="badge.id"
            class="badge"
            :class="[{ earned: badge.earned }, badge.rarity && `rarity-${badge.rarity}`]"
            :title="badge.detail"
        >
            <span v-if="badge.rarity" class="badge-stars">
                <span
                    v-for="n in badge.rarity"
                    :key="n"
                    :style="{ '--a': `${(n - 1 - (badge.rarity - 1) / 2) * 20}deg` }"
                    >★</span
                >
            </span>
            <span class="badge-token">
                <ItemIcon :file="artFile(badge.id)" :alt="badge.title" tint>
                    <component :is="ICONS[badge.id]" class="badge-glyph" :stroke-width="1.75" />
                </ItemIcon>
                <span v-if="badge.pull" class="badge-char">
                    <ItemIcon :file="game.iconFor(badge.pull)" :alt="badge.pull.name">{{
                        itemInitials(badge.pull.name)
                    }}</ItemIcon>
                </span>
            </span>
            <strong class="badge-title">{{ badge.title }}</strong>
        </li>
    </ul>
</template>

<script setup>
import { computed } from 'vue';
import {
    IconAward,
    IconBackpack,
    IconClover,
    IconConfetti,
    IconFeather,
    IconFlame,
    IconHourglass,
    IconMoneybag,
    IconPalette,
    IconPigMoney,
    IconRepeat,
    IconShovel,
    IconSkull,
    IconStars,
} from '@tabler/icons-vue';
import ItemIcon from './ItemIcon.vue';
import { usePullGame } from '../../composables/usePullGame.js';
import { useScrollFade } from '../../composables/useScrollFade.js';
import { itemInitials } from '../../../shared/pulls/items.js';

const ICONS = {
    'first-try': IconAward,
    'early-bird': IconFeather,
    'rock-bottom': IconShovel,
    'deja-vu': IconRepeat,
    'double-gold': IconStars,
    'gold-rush': IconFlame,
    'lucky-coin': IconClover,
    'cursed-coin': IconSkull,
    collector: IconBackpack,
    'big-day': IconConfetti,
    saver: IconPigMoney,
    'thousand-club': IconMoneybag,
    veteran: IconHourglass,
    'glow-up': IconPalette,
};

const props = defineProps({
    badges: { type: Array, required: true },
});

const game = usePullGame();

const { el, fadeClass, onScroll, onWheel } = useScrollFade();

const camelCase = (id) => id.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());

const artFile = (id) =>
    game.value.abbr ? `games/badges/${game.value.abbr.toLowerCase()}/${camelCase(id)}.webp` : null;

const sorted = computed(() => props.badges.filter((badge) => badge.earned).sort((a, b) => b.rarity - a.rarity));
</script>

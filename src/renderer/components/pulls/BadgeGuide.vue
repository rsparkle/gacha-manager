<template>
    <InfoHint title="Badge rules" :width="740">
        <table class="badge-guide">
            <thead>
                <tr>
                    <td class="badge-guide-notice">
                        <IconInfoCircle :size="14" aria-hidden="true" />
                        Limited banners only
                    </td>
                    <th v-for="rarity in RARITIES" :key="rarity" scope="col" :class="`rarity-${rarity}`">
                        <span class="badge-guide-tier" :aria-label="`${rarity} stars`">{{ '★'.repeat(rarity) }}</span>
                    </th>
                </tr>
            </thead>
            <tbody v-for="group in groups" :key="group.id">
                <tr class="badge-guide-group">
                    <th colspan="4" scope="colgroup">
                        <span class="badge-guide-title">{{ group.title }}</span>
                    </th>
                </tr>
                <tr v-for="badge in group.badges" :key="badge.id">
                    <th scope="row">
                        <span class="badge-guide-name">{{ badge.title }}</span>
                        <span class="badge-guide-hint">{{ badge.hint }}</span>
                    </th>
                    <td v-for="(tier, index) in badge.tiers" :key="index">
                        <span v-if="tier" class="badge-guide-tier" :class="`rarity-${tier.rarity}`">
                            {{ tier.label }}
                            <span v-if="tier.title" class="badge-guide-tier-name">{{ tier.title }}</span>
                        </span>
                    </td>
                </tr>
            </tbody>
        </table>
    </InfoHint>
</template>

<script setup>
import { IconInfoCircle } from '@tabler/icons-vue';
import InfoHint from '../InfoHint.vue';
import { RARITIES } from '../../../shared/pulls/badges.js';

defineProps({
    groups: { type: Array, required: true },
});
</script>

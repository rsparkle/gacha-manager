<template>
    <InfoHint title="How luck is measured" wide>
        <div class="luck-guide">
            <p v-if="pityExample" class="dialog-text">
                Each {{ game.topName }} scores its banner's expected pity minus the pity you got it at. Getting one at
                {{ pityExample.pity }} on {{ pityExample.label }}, which averages {{ pityExample.expected }}, gives +{{
                    pityExample.score
                }}.
            </p>
            <p v-if="coinExamples.length" class="dialog-text">
                On banners with a featured rate-up, the result counts too, based on how likely the win was.
                <template v-for="example in coinExamples" :key="example.label">
                    <template v-if="example.featuredHard">
                        On {{ example.label }} ({{ example.chance }}), a loss gives no guarantee, so it counts more: a
                        win adds up to +{{ example.win }} and a loss subtracts up to {{ example.loss }}, less the closer
                        you are to featured pity {{ example.featuredHard }}.
                    </template>
                    <template v-else>
                        On {{ example.label }} ({{ example.chance }}), a win adds +{{ example.win }} and a loss
                        subtracts {{ example.loss }}.
                    </template>
                </template>
            </p>
            <p class="dialog-text">The line adds these up over time. Above 0 means luckier than average.</p>

            <table class="luck-guide-table">
                <thead>
                    <tr>
                        <th scope="col">Banner</th>
                        <th scope="col">Base</th>
                        <th scope="col">Soft pity</th>
                        <th scope="col">Hard pity</th>
                        <th scope="col">Expected</th>
                        <th scope="col">Featured</th>
                    </tr>
                </thead>
                <tbody v-for="row in rows" :key="row.id">
                    <tr :class="{ 'has-steps': row.steps.length }">
                        <th scope="row">
                            <span class="luck-guide-name">{{ row.label }}</span>
                            <span v-for="note in row.notes" :key="note" class="luck-guide-note">{{ note }}</span>
                        </th>
                        <td>{{ row.base }}</td>
                        <td>{{ row.soft }}</td>
                        <td>{{ row.hard }}</td>
                        <td class="luck-guide-expected">{{ row.expected }}</td>
                        <td>{{ row.featured }}</td>
                    </tr>
                    <tr v-for="step in row.steps" :key="step.label" class="luck-guide-step">
                        <th scope="row" colspan="5">{{ step.label }}</th>
                        <td>{{ step.featured }}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </InfoHint>
</template>

<script setup>
import { computed } from 'vue';
import InfoHint from '../InfoHint.vue';
import { usePullGame } from '../../composables/usePullGame.js';
import { DEFAULT_BASE_RATE, expectedPity, featuredChance, lossCost, radianceRate } from '../../../shared/pulls/odds.js';
import { countsCoinFlips, isLimited } from '../../../shared/pulls/banners.js';

const props = defineProps({
    banners: { type: Array, required: true },
});

const game = usePullGame();

const percent = (value) => `${Number((value * 100).toFixed(3))}%`;

const notesFor = (banner) => {
    const { rule } = banner;

    return [
        rule.plateau && `Flat ${percent(rule.plateau)} from pull ${rule.soft}`,
        rule.radiance && 'Capturing Radiance: better odds after losses',
        rule.featuredRate && 'Losses can still be the featured one (1 in 8)',
        rule.featuredHard && `Featured guaranteed by pull ${rule.featuredHard}`,
        rule.offRate && "Losses don't reset pity, so they're left out of the line",
        rule.estimated && 'Soft pity curve is estimated',
        rule.guarantee === false && 'No guarantee after a loss',
        rule.periodGuarantee && `First ${game.value.topName} of each banner is featured`,
        rule.rateUp && !countsCoinFlips(banner) && "Wins and losses aren't scored here, only pity",
    ].filter(Boolean);
};

const radianceSteps = ({ featured }) =>
    featured
        .reduce((steps, chance, counter) => {
            const last = steps.at(-1);

            if (last?.chance === chance) last.to = counter;
            else steps.push({ chance, from: counter, to: counter });

            return steps;
        }, [])
        .map((step) => ({
            label: `Radiance ${step.from === step.to ? step.from : `${step.from}–${step.to}`}`,
            featured: percent(step.chance),
        }));

const featuredFor = (banner) => {
    if (banner.rule.radiance) return percent(radianceRate(banner.rule.radiance));
    if (banner.rule.rateUp) return percent(featuredChance(banner.rule));

    return isLimited(banner) ? '100%' : '-';
};

const scored = computed(() => props.banners.filter((banner) => banner.rule?.hard && !banner.oneTime));

const pityExample = computed(() => {
    const banner = scored.value.find((option) => option.limited) ?? scored.value[0];

    if (!banner) return null;

    const expected = Math.round(expectedPity(banner.rule));
    const pity = Math.round(expected * 0.65);

    return { label: banner.label, expected, pity, score: expected - pity };
});

const coinExamples = computed(() => {
    const seen = new Set();

    return scored.value
        .filter((banner) => countsCoinFlips(banner) && !banner.rule.offRate)
        .map((banner) => ({ banner, chance: featuredChance(banner.rule) }))
        .filter(({ chance }) => !seen.has(chance) && seen.add(chance))
        .slice(0, 2)
        .map(({ banner, chance }) => {
            const weight = lossCost(banner.rule, 1) ?? expectedPity(banner.rule);

            return {
                label: banner.label,
                chance: percent(chance),
                win: Math.round(weight * (1 - chance)),
                loss: Math.round(weight * chance),
                featuredHard: lossCost(banner.rule, 1) === null ? null : banner.rule.featuredHard,
            };
        });
});

const rows = computed(() =>
    scored.value.map((banner) => {
        const { rule } = banner;

        return {
            id: banner.id,
            label: banner.label,
            notes: notesFor(banner),
            base: percent((rule.base ?? DEFAULT_BASE_RATE) + (rule.offRate ?? 0)),
            soft: rule.soft ?? '-',
            hard: rule.hard,
            expected: expectedPity(rule).toFixed(1),
            featured: featuredFor(banner),
            steps: rule.radiance ? radianceSteps(rule.radiance) : [],
        };
    }),
);
</script>

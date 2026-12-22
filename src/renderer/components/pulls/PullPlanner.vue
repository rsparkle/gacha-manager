<template>
    <div class="planner">
        <div class="planner-form">
            <div class="planner-state-head">
                <span class="planner-label" :class="{ 'is-custom': custom }">{{ stateLabel }}</span>
                <button
                    v-if="custom"
                    class="planner-state-btn planner-state-reset"
                    aria-label="Reset to history"
                    :title="history ? 'Reset to history' : 'Reset'"
                    @click="reset"
                >
                    ×
                </button>
                <button
                    class="planner-state-btn planner-setup-btn"
                    aria-label="Planner setup"
                    title="Banners and pity"
                    @click="setupOpen = true"
                >
                    <IconSettings :size="14" aria-hidden="true" />
                </button>
            </div>

            <label v-if="perPull" class="planner-field">
                <span class="planner-label">{{ currency || 'Currency' }}</span>
                <input
                    :value="amount"
                    class="planner-input"
                    type="number"
                    min="0"
                    :step="perPull"
                    inputmode="numeric"
                    @input="amount = $event.target.value"
                />
            </label>

            <label v-for="name in ticketNames" :key="name" class="planner-field">
                <span class="planner-label">{{ name }}</span>
                <input
                    :value="tickets[name]"
                    class="planner-input"
                    type="number"
                    min="0"
                    inputmode="numeric"
                    @input="tickets[name] = $event.target.value"
                />
            </label>
            <span v-if="bound" class="planner-note">Each ticket only counts on its own banner</span>

            <label v-if="perPull && paidName" class="planner-field">
                <span class="planner-label">{{ paidName }}</span>
                <input
                    :value="paid"
                    class="planner-input"
                    type="number"
                    min="0"
                    inputmode="numeric"
                    @input="paid = $event.target.value"
                />
            </label>

            <div v-for="{ id, state } in shownRows" :key="id" class="planner-field">
                <span class="planner-label">{{ state.banner.label }}</span>
                <div class="chart-tabs">
                    <button
                        v-for="count in state.maxCopies"
                        :key="count"
                        class="chart-tab planner-copy"
                        :class="{ active: count === state.target }"
                        :aria-pressed="count === state.target"
                        @click="pick(state, count)"
                    >
                        {{ copyLabel(state.banner, count) }}
                    </button>
                </div>
                <span v-if="state.multiOnly" class="planner-note">10-pulls only</span>
                <span v-if="state.fresh" class="planner-note">After the character</span>
            </div>
        </div>

        <div class="planner-result">
            <p class="planner-headline">
                <strong>{{ formatChance(chance) }}</strong>
                chance of {{ goal }} with {{ formatPulls(available) }}{{ boundSuffix }}
            </p>

            <div class="planner-chart">
                <div class="planner-plot" :style="{ height: `${HEIGHT}px` }">
                    <div ref="frame" class="planner-window chart-zoom" :class="{ zoomed, dragging }" v-on="events">
                        <svg
                            class="chart-svg"
                            :viewBox="`${zoomStart * 100} 0 ${(zoomEnd - zoomStart) * 100} ${HEIGHT}`"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                        >
                            <line
                                v-for="tick in Y_TICKS"
                                :key="tick"
                                class="planner-grid"
                                x1="0"
                                x2="100"
                                :y1="y(tick)"
                                :y2="y(tick)"
                            />
                            <line
                                v-for="mark in marks"
                                :key="mark.chance"
                                class="planner-drop"
                                :x1="mark.x"
                                :x2="mark.x"
                                :y1="y(mark.chance)"
                                :y2="y(0)"
                            />
                            <path class="chart-area" :d="paths.area" />
                            <path class="chart-line" :d="paths.line" />
                            <line class="planner-now" :x1="nowX" :x2="nowX" :y1="y(1)" :y2="y(0)" />
                        </svg>

                        <span
                            v-for="tick in xTicks"
                            :key="tick"
                            class="planner-x-label"
                            :style="{ left: `${place(x(tick))}%`, top: `${y(0) + 6}px` }"
                            >{{ tick }}</span
                        >

                        <template v-for="mark in marks" :key="mark.chance">
                            <span
                                class="chart-dot"
                                :style="{ left: `${place(mark.x)}%`, top: `${y(mark.chance)}px` }"
                            />
                            <span
                                class="planner-mark-label"
                                :class="{ flip: place(mark.x) > 80 }"
                                :style="{ left: `${place(mark.x)}%`, top: `${y(mark.chance)}px` }"
                                >{{ mark.chance * 100 }}% · {{ mark.pulls }}</span
                            >
                        </template>

                        <span
                            class="chart-dot planner-now-dot"
                            :style="{ left: `${place(nowX)}%`, top: `${y(chance)}px` }"
                        />
                        <span
                            class="planner-now-label"
                            :class="{ flip: place(nowX) > 70 }"
                            :style="{
                                left: `${place(nowX)}%`,
                                top: `${Math.min(Math.max(y(chance), TOP + 24), y(0.15))}px`,
                            }"
                            >{{ formatPulls(available) }} → {{ formatChance(chance) }}</span
                        >
                    </div>

                    <span v-for="tick in Y_TICKS" :key="tick" class="planner-y-label" :style="{ top: `${y(tick)}px` }"
                        >{{ tick * 100 }}%</span
                    >

                    <button v-if="zoomed" class="pulls-btn chart-reset planner-reset" @click="resetZoom">
                        Reset zoom
                    </button>
                </div>
            </div>
        </div>

        <BaseDialog :open="setupOpen" title="Planner setup" :actions="false" @close="setupOpen = false">
            <fieldset
                v-for="{ id, kind, options, state } in shownRows"
                :key="id"
                class="dialog-fieldset planner-setup-row"
            >
                <div class="planner-setup-head">
                    <span class="planner-label">{{ kind }}</span>
                    <select v-if="options.length > 1" v-model="state.bannerId" class="pulls-select">
                        <option v-for="option in options" :key="option.id" :value="option.id">
                            {{ option.label }}
                        </option>
                    </select>
                    <span v-else class="planner-setup-name">{{ state.banner.label }}</span>
                    <span class="planner-note" :class="{ 'is-covered': state.custom }">{{
                        state.custom
                            ? 'Custom pity'
                            : state.fresh
                              ? 'Pity 0, after the character'
                              : state.history
                                ? 'Pity from your history'
                                : 'No history, pity 0'
                    }}</span>
                </div>

                <div class="planner-pity">
                    <label v-if="!state.featuredOnly" class="planner-field">
                        <span class="planner-label">{{
                            state.featuredHard ? `Any ${game.topName} pity` : 'Current pity'
                        }}</span>
                        <input
                            v-model="state.pity"
                            class="planner-input"
                            type="number"
                            :min="state.pityBase"
                            :max="state.banner.rule.hard - 1"
                            :step="state.pullStep"
                            inputmode="numeric"
                        />
                        <span v-if="state.featuredHard" class="planner-note"
                            >guaranteed at {{ state.banner.rule.hard }}</span
                        >
                    </label>
                    <label v-if="state.featuredHard" class="planner-field">
                        <span class="planner-label">Featured pity</span>
                        <input
                            v-model="state.featured"
                            class="planner-input"
                            type="number"
                            :min="state.featuredBase"
                            :max="state.featuredHard - 1"
                            :step="state.pullStep"
                            inputmode="numeric"
                        />
                        <span class="planner-note"
                            >guaranteed at {{ state.featuredHard
                            }}{{ state.banner.rule.estimated ? ', soft pity curve estimated' : '' }}</span
                        >
                    </label>
                    <label v-if="state.hasFatePoint" class="planner-field">
                        <span class="planner-label">Fate Points</span>
                        <input
                            v-model="state.fatePoint"
                            class="planner-input"
                            type="number"
                            min="0"
                            max="1"
                            inputmode="numeric"
                        />
                    </label>
                    <button
                        v-else-if="state.hasGuarantee"
                        type="button"
                        class="chart-tab planner-guarantee"
                        :class="{ active: state.guaranteed }"
                        :aria-pressed="state.guaranteed"
                        @click="state.guaranteed = !state.guaranteed"
                    >
                        Guaranteed
                    </button>
                    <button
                        v-if="state.hasSpecial"
                        type="button"
                        class="chart-tab planner-guarantee"
                        :class="{ active: state.special }"
                        :aria-pressed="state.special"
                        :title="`The first ${game.topName} of each banner period is always the featured one`"
                        @click="state.special = !state.special"
                    >
                        First {{ game.topName }} guaranteed
                    </button>
                    <label
                        v-if="state.radianceMax"
                        class="planner-field"
                        title="Capturing Radiance counter, worked out from your history: +1 per lost 50:50, down on wins. At 3 the next 50:50 is a guaranteed win."
                    >
                        <span class="planner-label">Radiance</span>
                        <input
                            v-model="state.radiance"
                            class="planner-input"
                            type="number"
                            min="0"
                            :max="state.radianceMax"
                            inputmode="numeric"
                        />
                    </label>
                </div>
            </fieldset>
        </BaseDialog>
    </div>
</template>

<script setup>
import { computed, onActivated, reactive, ref, toRef, watch } from 'vue';
import { IconSettings } from '@tabler/icons-vue';
import BaseDialog from '../BaseDialog.vue';
import { formatChance, formatPulls, whole } from '../../../shared/pulls/format.js';
import { chanceWith, combinePlans, pullsFor } from '../../../shared/pulls/planner.js';
import { patchStarts } from '../../../shared/pulls/insights.js';
import { currencyPulls, patchOrder, savingsFields } from '../../../shared/pulls/savings.js';
import { holds } from '../../../shared/pulls/banners.js';
import { linePath, areaPath } from '../../lib/chartPath.js';
import { usePullGame } from '../../composables/usePullGame.js';
import { usePlannerRow } from '../../composables/usePlannerRow.js';
import { useChartZoom } from '../../composables/useChartZoom.js';

const props = defineProps({
    banners: { type: Array, required: true },
    activeBanners: { type: Array, default: () => [] },
    account: { type: Object, default: null },
});

const TOP = 10;
const PLOT = 180;
const HEIGHT = TOP + PLOT + 24;
const Y_TICKS = [0, 0.25, 0.5, 0.75, 1];
const X_STEPS = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
const MIN_PULLS = 20;

const game = usePullGame();

const perPull = computed(() => game.value.adapter.currency?.perPull ?? null);
const currency = computed(() => game.value.adapter.currency?.name ?? '');
const paidName = computed(() => game.value.adapter.currency?.paid?.name ?? null);

const amount = ref(0);
const paid = ref(0);
const tickets = reactive({});
const setupOpen = ref(false);

const fields = computed(() => savingsFields(game.value.adapter));

const latestSavings = () => {
    const savings = props.account?.savings ?? [];
    const logged = savings.map((row) => row.patch);
    const known = patchStarts(game.value.adapter, game.value.config).map((period) => period.label);
    const latest = patchOrder(known, logged).findLast((label) => logged.includes(label));

    return savings.find((row) => row.patch === latest)?.amounts ?? {};
};

const loadAmounts = () => {
    const values = latestSavings();

    amount.value = values.currency ?? 0;
    paid.value = values.paid ?? 0;

    for (const field of fields.value) {
        if (field.id !== 'currency' && field.id !== 'paid') tickets[field.label] = values[field.id] ?? 0;
    }
};

loadAmounts();

onActivated(loadAmounts);

const preferred = toRef(props, 'activeBanners');
const asKind = (banner, kind) => (banner.mixed ? { ...banner, ...banner.mixed[kind] } : banner);

const characterOptions = computed(() =>
    props.banners.filter((banner) => holds(banner, 'character')).map((banner) => asKind(banner, 'character')),
);
const character = usePlannerRow(characterOptions, preferred, 1);

const weaponOptions = computed(() =>
    props.banners.filter((banner) => holds(banner, 'weapon')).map((banner) => asKind(banner, 'weapon')),
);
const afterCharacter = (banner) =>
    Boolean(banner?.group === 'both' && character.target && banner.id === character.banner?.id);
const weapon = usePlannerRow(weaponOptions, preferred, null, afterCharacter);

const rows = computed(() => [
    { id: 'character', kind: 'Character', options: characterOptions.value, state: character },
    { id: 'weapon', kind: 'Weapon', options: weaponOptions.value, state: weapon },
]);

const shownRows = computed(() => rows.value.filter((row) => row.state.banner));
const selected = computed(() => shownRows.value.map((row) => row.state).filter((state) => state.target));

watch(
    () => [shownRows.value.length, selected.value.length],
    () => {
        if (!selected.value.length && shownRows.value.length) shownRows.value[0].state.copies = 1;
    },
    { immediate: true },
);

const pick = (state, count) => {
    if (state.target !== count) {
        state.copies = count;
        return;
    }

    if (selected.value.length > 1) state.copies = null;
};

const copyLabel = (banner, count) =>
    banner.copySymbol ? `${banner.copySymbol}${banner.characters ? count - 1 : count}` : `${count}`;

const ticketNames = computed(() => [...new Set(selected.value.map((row) => row.ticket))]);

const fillTickets = () => {
    for (const name of ticketNames.value) tickets[name] ??= 0;
};

watch(ticketNames, fillTickets, { immediate: true });

watch(currency, () => {
    for (const name of Object.keys(tickets)) delete tickets[name];
    loadAmounts();
    fillTickets();
});
const bound = computed(() => ticketNames.value.length > 1);
const ticketCount = (name) => whole(tickets[name]);

const available = computed(() => {
    const fromCurrency = currencyPulls(game.value.adapter, whole(amount.value), whole(paid.value));

    return fromCurrency + (bound.value ? 0 : ticketCount(ticketNames.value[0]));
});

const boundSuffix = computed(() =>
    bound.value
        ? ticketNames.value
              .filter((name) => ticketCount(name) > 0)
              .map((name) => ` + ${ticketCount(name).toLocaleString('en')} ${name}`)
              .join('')
        : '',
);

const goal = computed(() => {
    if (selected.value.length === 1 && !selected.value[0].banner.copySymbol) {
        const count = selected.value[0].target;

        return count === 1 ? '1 copy' : `${count} copies`;
    }

    return selected.value.map((row) => copyLabel(row.banner, row.target)).join(' + ');
});

const custom = computed(() => selected.value.some((row) => row.custom));
const history = computed(() => selected.value.some((row) => row.history));
const stateLabel = computed(() => {
    if (custom.value) return 'Custom pity';

    return history.value ? 'Pity from your history' : 'No history, pity 0';
});

const reset = () => {
    for (const row of selected.value) row.reset();
};

const curve = computed(() =>
    combinePlans(
        selected.value.map((row) => ({
            curve: row.curve,
            free: bound.value ? ticketCount(row.ticket) : 0,
            step: row.pullStep,
        })),
    ),
);
const end = computed(() => curve.value.length - 1);
const chance = computed(() => chanceWith(curve.value, available.value));
const half = computed(() => pullsFor(curve.value, 0.5));
const likely = computed(() => pullsFor(curve.value, 0.9));
const maxX = computed(() => Math.max(end.value, Math.min(available.value, Math.round(end.value * 1.25)), 1));

const x = (pulls) => (Math.min(pulls, maxX.value) / maxX.value) * 100;
const y = (value) => TOP + (1 - value) * PLOT;

const {
    frame,
    start: zoomStart,
    end: zoomEnd,
    zoomed,
    dragging,
    place,
    events,
    reset: resetZoom,
} = useChartZoom(curve, () => MIN_PULLS / maxX.value);

const xTicks = computed(() => {
    const low = zoomStart.value * maxX.value;
    const high = zoomEnd.value * maxX.value;
    const step = X_STEPS.find((size) => (high - low) / size <= 8) ?? X_STEPS.at(-1);
    const first = Math.ceil(low / step);

    return Array.from({ length: Math.floor(high / step) - first + 1 }, (_, i) => (first + i) * step);
});

const paths = computed(() => {
    const coords = curve.value.map((value, pulls) => [x(pulls), y(value)]);

    if (maxX.value > end.value) coords.push([100, y(curve.value.at(-1))]);

    return { line: linePath(coords), area: areaPath(coords, y(0)) };
});

const nowX = computed(() => x(available.value));
const marks = computed(() =>
    [
        [0.5, half.value],
        [0.9, likely.value],
    ].flatMap(([value, pulls]) => (pulls === null ? [] : [{ chance: value, pulls, x: x(pulls) }])),
);
</script>

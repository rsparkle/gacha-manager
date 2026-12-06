<template>
    <div class="savings">
        <PatchChart v-if="series.length" :series="series" :highlight="hoveredIndex" @hover="onHover" />

        <div class="savings-list">
            <div v-for="row in shownRows" :key="row.patch" class="savings-card" :class="{ lit: hovered === row.patch }">
                <div class="savings-card-head">
                    <select
                        :value="row.patch"
                        class="pulls-select savings-patch"
                        @change="setPatch(row, $event.target.value)"
                    >
                        <option v-for="patch in optionsFor(row)" :key="patch" :value="patch">{{ patch }}</option>
                    </select>
                    <button
                        class="planner-state-btn planner-state-reset"
                        :aria-label="`Remove ${row.patch}`"
                        title="Remove"
                        @click="removeRow(row)"
                    >
                        ×
                    </button>
                </div>
                <label v-for="(field, index) in fields" :key="field.id" class="planner-field">
                    <span class="planner-label savings-head" :title="field.label">{{ field.label }}</span>
                    <input
                        :value="row.amounts[field.id] ?? ''"
                        class="planner-input"
                        type="number"
                        min="0"
                        :step="field.id === 'currency' ? perPull : 1"
                        inputmode="numeric"
                        @input="setAmount(row, field.id, $event.target.value)"
                        @change="save"
                        @paste="pasteCells($event, row, index)"
                    />
                </label>
            </div>
        </div>

        <button v-if="nextPatch" class="planner-state-btn savings-add" @click="addRow">Add patch</button>
    </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import PatchChart from './PatchChart.vue';
import { patchStarts } from '../../../shared/pulls/insights.js';
import { patchOrder, savingsFields, savingsPulls } from '../../../shared/pulls/savings.js';
import { whole } from '../../../shared/pulls/format.js';
import { useAccounts } from '../../composables/useAccounts.js';
import { useConfirm } from '../../composables/useConfirm.js';
import { useNotification } from '../../composables/useNotification.js';
import { usePullGame } from '../../composables/usePullGame.js';

const props = defineProps({
    account: { type: Object, required: true },
});

const game = usePullGame();
const { updateAccount } = useAccounts();
const { createNotification } = useNotification();
const { confirm } = useConfirm();

const fields = computed(() => savingsFields(game.value.adapter));
const perPull = computed(() => game.value.adapter.currency?.perPull ?? 1);

const DAY_SECONDS = 24 * 60 * 60;

const startedBy = (seconds) =>
    patchStarts(game.value.adapter, game.value.config)
        .filter((period) => period.at <= seconds)
        .map((period) => period.label);

const begun = computed(() => startedBy(Date.now() / 1000));
const addable = computed(() => startedBy(Date.now() / 1000 + DAY_SECONDS));

const isFilled = (row) => Object.keys(row.amounts).length > 0;

const initialRows = () => {
    const saved = (props.account.savings ?? []).map((row) => ({ patch: row.patch, amounts: { ...row.amounts } }));
    const current = begun.value.at(-1);

    return current && !saved.some((row) => row.patch === current) ? [...saved, { patch: current, amounts: {} }] : saved;
};

const rows = ref(initialRows());

const order = computed(() =>
    patchOrder(
        addable.value,
        rows.value.map((row) => row.patch),
    ),
);

const sorted = computed(() =>
    [...rows.value].sort((a, b) => order.value.indexOf(a.patch) - order.value.indexOf(b.patch)),
);
const shownRows = computed(() => [...sorted.value].reverse());

const used = computed(() => new Set(rows.value.map((row) => row.patch)));
const nextPatch = computed(() => [...addable.value].reverse().find((patch) => !used.value.has(patch)) ?? null);

const optionsFor = (row) => order.value.filter((patch) => patch === row.patch || !used.value.has(patch));

const save = async () => {
    const savings = rows.value.filter(isFilled).map((row) => ({ patch: row.patch, amounts: { ...row.amounts } }));

    try {
        await updateAccount(game.value.name, props.account.id, { savings });
    } catch (err) {
        createNotification('error', `Error: ${err.message}`, 2500);
    }
};

const addRow = () => {
    if (!nextPatch.value) return;

    rows.value.push({ patch: nextPatch.value, amounts: {} });
};

const removeRow = async (row) => {
    if (isFilled(row) && !(await confirm(`Remove your savings for ${row.patch}?`, { confirmText: 'Remove' }))) return;

    rows.value = rows.value.filter((candidate) => candidate !== row);
    save();
};

const setPatch = (row, patch) => {
    row.patch = patch;
    save();
};

const setAmount = (row, id, value) => {
    if (value === '') delete row.amounts[id];
    else row.amounts[id] = whole(value);
};

const toAmount = (cell) => {
    const digits = cell
        .trim()
        .replace(/[.,]\d{1,2}$/, '')
        .replace(/[^\d]/g, '');

    return digits === '' ? null : Number(digits);
};

const fillRow = (row, cells, from) => {
    cells.forEach((cell, offset) => {
        const field = fields.value[from + offset];

        if (!field) return;

        const amount = toAmount(cell);

        if (amount === null) delete row.amounts[field.id];
        else row.amounts[field.id] = amount;
    });
};

const rowFor = (patch) => {
    let row = rows.value.find((candidate) => candidate.patch === patch);

    if (!row) {
        row = { patch, amounts: {} };
        rows.value.push(row);
        row = rows.value.at(-1);
    }

    return row;
};

const pasteCells = (event, row, from) => {
    const lines = event.clipboardData
        .getData('text/plain')
        .replace(/\r/g, '')
        .replace(/\n+$/, '')
        .split('\n')
        .map((line) => line.split('\t'));

    if (lines.length < 2 && lines[0].length < 2) return;

    event.preventDefault();

    const data = lines.filter((cells) => cells.some((cell) => /\d/.test(cell)));
    const labeled = data.length > 0 && data.every((cells) => order.value.includes(cells[0].trim()));

    if (labeled) {
        for (const cells of data) fillRow(rowFor(cells[0].trim()), cells.slice(1), 0);
    } else {
        const targets = [...shownRows.value];
        const start = targets.indexOf(row);

        for (const [offset, cells] of lines.entries()) {
            let target = targets[start + offset];

            if (!target) {
                if (!nextPatch.value) break;
                target = rowFor(nextPatch.value);
            }

            fillRow(target, cells, from);
        }
    }

    save();
};

const series = computed(() =>
    sorted.value
        .filter(isFilled)
        .map((row, index) => ({ index, label: row.patch, count: savingsPulls(game.value.adapter, row.amounts) })),
);

const hovered = ref(null);
const hoveredIndex = computed(() => series.value.find((point) => point.label === hovered.value)?.index ?? null);

const onHover = (index) => {
    hovered.value = index === null ? null : (series.value[index]?.label ?? null);
};
</script>

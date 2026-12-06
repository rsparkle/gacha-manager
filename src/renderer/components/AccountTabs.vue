<template>
    <div class="account-nav">
        <div class="account-nav-list">
            <div
                v-for="account in accounts"
                :key="account.id"
                class="account-tab"
                :class="{ active: selectedId === account.id }"
                tabindex="0"
                @click="emit('select', account.id)"
                @keydown.enter.self="emit('select', account.id)"
            >
                <template v-if="rename">
                    <span v-if="!labelEdit.isEditing(account.id)" @click.stop="startLabelEdit(account)">
                        {{ accountName(account) }}
                    </span>

                    <input
                        v-else
                        :ref="(el) => (labelEdit.input = el)"
                        v-model="labelEdit.value"
                        class="account-label-input"
                        type="text"
                        :style="{ width: Math.max(labelEdit.value.length, 4) + 1 + 'ch' }"
                        @keydown.enter.prevent="labelEdit.commit()"
                        @keydown.esc.prevent="labelEdit.cancel()"
                        @keydown.tab.prevent="commitAndMoveToNext(account)"
                        @blur="labelEdit.finish()"
                    />
                </template>

                <template v-else>{{ accountName(account) }}</template>
            </div>

            <button class="account-tab-add" title="Add account" aria-label="Add account" @click="emit('add')">+</button>
        </div>

        <slot />
    </div>
</template>

<script setup>
import { nextTick, watch } from 'vue';
import { accountName } from '../../shared/format.js';
import { useInlineEdit } from '../composables/useInlineEdit.js';

const props = defineProps({
    accounts: { type: Array, required: true },
    selectedId: { type: [String, Number], default: null },
    rename: { type: Function, default: null },
});

const emit = defineEmits(['select', 'add']);

const findAccount = (accountId) => props.accounts.find((account) => account.id === accountId);

const labelEdit = useInlineEdit({
    read: (accountId) => findAccount(accountId)?.label ?? '',
    save: (label, accountId) => (label === findAccount(accountId)?.label ? true : props.rename(label, accountId)),
});

watch(
    () => props.selectedId,
    () => labelEdit.cancel(),
);

const startLabelEdit = (account) => {
    if (props.selectedId !== account.id) {
        emit('select', account.id);
        return;
    }

    labelEdit.start(account.id);
};

const commitAndMoveToNext = async (account) => {
    if (!(await labelEdit.commit())) return;

    const index = props.accounts.findIndex((candidate) => candidate.id === account.id);
    const next = index === -1 ? null : props.accounts[index + 1];

    if (!next) return;

    emit('select', next.id);
    await nextTick();
    labelEdit.start(next.id);
};
</script>

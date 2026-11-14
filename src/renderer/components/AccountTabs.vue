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
                <slot name="label" :account="account">{{ accountLabel(account) }}</slot>
            </div>

            <slot name="list-end" />
        </div>

        <slot />
    </div>
</template>

<script setup>
defineProps({
    accounts: { type: Array, required: true },
    selectedId: { type: [String, Number], default: null },
});

const emit = defineEmits(['select']);

const accountLabel = (account) => account.label || account.uid || 'New Account';
</script>

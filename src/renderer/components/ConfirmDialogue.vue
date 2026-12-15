<template>
    <dialog ref="dialog" class="confirm-overlay" @cancel.prevent="cancel" @keydown.esc.stop @click="onClick">
        <div v-if="shown" class="confirm-dialog">
            <p class="confirm-message">{{ shown.message }}</p>
            <div class="confirm-actions">
                <button class="confirm-btn confirm-btn--cancel" @click="shown.onCancel()">
                    {{ shown.cancelText }}
                </button>
                <button class="confirm-btn confirm-btn--danger" @click="shown.onConfirm()">
                    {{ shown.confirmText }}
                </button>
            </div>
        </div>
    </dialog>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue';
import { useConfirm } from '../composables/useConfirm.js';

const { confirmState } = useConfirm();

const dialog = ref(null);
const shown = ref(null);

watch(confirmState, async (state) => {
    if (!state) {
        dialog.value?.close();
        return;
    }

    shown.value = state;
    await nextTick();
    if (!dialog.value.open) dialog.value.showModal();
});

const cancel = () => confirmState.value?.onCancel();

const onClick = (event) => {
    if (event.target === dialog.value) cancel();
};
</script>

<style scoped>
.confirm-overlay {
    max-width: none;
    max-height: none;
    padding: 0;
    border: none;
    background: transparent;
    overflow: visible;
}

.confirm-overlay[open] {
    animation: confirm-in 120ms ease-out;
}

.confirm-overlay::backdrop {
    background: var(--overlay);
    animation: confirm-in 120ms ease-out;
}

@keyframes confirm-in {
    from {
        opacity: 0;
    }
}

.confirm-dialog {
    background: var(--card-solid);
    border: 1px solid var(--border-hover);
    border-radius: 14px;
    padding: 24px 28px;
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 300px;
    max-width: 400px;
    box-shadow: var(--shadow-modal);
}

.confirm-message {
    margin: 0;
    font-size: 14px;
    font-weight: 500;
    color: var(--text);
    line-height: 1.5;
}

.confirm-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
}

.confirm-btn {
    padding: 8px 16px;
    border-radius: 8px;
    font-size: 11px;
    font-weight: 600;
    font-family: var(--font-mono);
    cursor: pointer;
    transition:
        background-color 120ms ease,
        border-color 120ms ease,
        color 120ms ease;
}

.confirm-btn--cancel {
    background: var(--panel-hover);
    border: 1px solid var(--border-hover);
    color: var(--muted2);
}

@media (hover: hover) {
    .confirm-btn--cancel:hover {
        border-color: var(--border-selected);
        color: var(--text);
    }
}

.confirm-btn--danger {
    background: color-mix(in srgb, var(--danger) 10%, var(--panel));
    border: 1px solid color-mix(in srgb, var(--danger) 55%, var(--panel));
    color: var(--danger);
}

@media (hover: hover) {
    .confirm-btn--danger:hover {
        background: color-mix(in srgb, var(--danger) 22%, var(--panel));
        border-color: var(--danger);
        color: var(--danger);
    }
}
</style>

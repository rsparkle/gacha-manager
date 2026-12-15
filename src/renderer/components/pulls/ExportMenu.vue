<template>
    <span class="export-menu" @keydown.esc="closeMenu" @focusout="onFocusOut">
        <button
            type="button"
            class="pulls-btn export-toggle"
            aria-haspopup="menu"
            :aria-expanded="open"
            :disabled="disabled"
            @click="open = !open"
        >
            Export <span class="export-caret" aria-hidden="true">▾</span>
        </button>
        <span v-if="open" class="export-options" role="menu">
            <button type="button" role="menuitem" class="export-option" @click="pick('copy')">Copy image</button>
            <button type="button" role="menuitem" class="export-option" @click="pick('save')">Save as PNG</button>
            <button v-if="clip" type="button" role="menuitem" class="export-option" @click="pick('clip')">
                Save clip
            </button>
        </span>
    </span>
</template>

<script setup>
import { ref, watch } from 'vue';

const props = defineProps({
    disabled: { type: Boolean, default: false },
    clip: { type: Boolean, default: false },
});

const emit = defineEmits(['copy', 'save', 'clip']);

const open = ref(false);

const pick = (action) => {
    open.value = false;
    emit(action);
};

const closeMenu = (event) => {
    if (!open.value) return;

    event.preventDefault();
    open.value = false;
};

const onFocusOut = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) open.value = false;
};

watch(
    () => props.disabled,
    (disabled) => {
        if (disabled) open.value = false;
    },
);
</script>

<style scoped>
.export-menu {
    position: relative;
    display: inline-flex;
}

.export-toggle {
    gap: 6px;
}

.export-caret {
    color: var(--muted);
    font-size: 10px;
}

.export-options {
    position: absolute;
    top: calc(100% + 4px);
    right: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 100%;
    padding: 4px;
    border: 1px solid var(--border-hover);
    border-radius: 6px;
    background: var(--panel);
    box-shadow: var(--shadow-popover);
}

.export-option {
    padding: 6px 8px;
    border: 0;
    border-radius: 4px;
    background: none;
    color: var(--muted2);
    cursor: pointer;
    font-size: 12px;
    font-weight: 600;
    text-align: left;
    white-space: nowrap;
    transition:
        background-color 120ms ease,
        color 120ms ease;
}

@media (hover: hover) {
    .export-option:hover {
        background: var(--panel-hover);
        color: var(--text);
    }
}

.export-option:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
}
</style>

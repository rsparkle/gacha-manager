<template>
    <span class="hint-badge hover-hint" tabindex="0" :aria-label="text">
        ?
        <span class="hover-hint-tip" role="tooltip">{{ text }}</span>
    </span>
</template>

<script setup>
defineProps({
    text: { type: String, required: true },
});
</script>

<style scoped>
.hover-hint {
    position: relative;
    cursor: help;
    outline: 0;
}

.hover-hint-tip {
    position: absolute;
    top: calc(100% + 8px);
    left: -8px;
    z-index: 30;
    width: max-content;
    max-width: 280px;
    padding: 8px 10px;
    border: 1px solid var(--border-hover);
    border-radius: 6px;
    background: var(--bg);
    box-shadow: var(--shadow-modal);
    color: var(--muted2);
    font-size: 12px;
    font-weight: 600;
    line-height: 1.45;
    white-space: normal;
    opacity: 0;
    pointer-events: none;
    transform: translateY(-4px);
    transition:
        opacity 120ms ease,
        transform 120ms ease;
}

.hover-hint:hover .hover-hint-tip,
.hover-hint:focus-visible .hover-hint-tip {
    opacity: 1;
    transform: none;
}
</style>

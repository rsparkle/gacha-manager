<template>
    <div class="galaxy-shelf">
        <button
            v-for="model in models"
            :key="model.year"
            class="galaxy-card"
            :class="{ active: model.year === selected }"
            :aria-pressed="model.year === selected"
            @click="emit('select', model.year)"
        >
            <canvas :ref="(el) => setCanvas(model.year, el)" class="galaxy-card-canvas" />
            <span class="galaxy-card-foot">
                <span class="galaxy-card-year">{{ model.year }}</span>
                <span class="galaxy-card-count">{{ formatPulls(model.count) }}</span>
                <span class="galaxy-card-traits">
                    <span
                        v-for="key in earned(model)"
                        :key="key"
                        class="galaxy-trait-icon small"
                        :style="{ '--c': traits[key].color }"
                        :title="traits[key].name"
                        ><component :is="traits[key].icon"
                    /></span>
                </span>
            </span>
        </button>
    </div>
</template>

<script setup>
import { GALAXY_TRAITS } from '../../../shared/pulls/galaxy.js';
import { formatPulls } from '../../../shared/pulls/format.js';

defineProps({
    models: { type: Array, required: true },
    selected: { type: Number, default: null },
    traits: { type: Object, required: true },
});

const emit = defineEmits(['select']);

const canvases = new Map();

const setCanvas = (year, el) => {
    if (el) canvases.set(year, el);
    else canvases.delete(year);
};

const earned = (model) => GALAXY_TRAITS.filter((key) => model.traits[key]);

defineExpose({ canvases });
</script>

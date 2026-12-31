<template>
    <canvas ref="canvas" class="cover-image" aria-hidden="true" />
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { drawCover } from '../lib/coverImage.js';

const props = defineProps({
    urls: { type: Array, required: true },
});

const canvas = ref(null);
const exactSize = 'devicePixelContentBoxSize' in ResizeObserverEntry.prototype;

let image = null;
let width = 0;
let height = 0;

const draw = () => {
    if (!canvas.value || !image || !width || !height) return;

    canvas.value.width = width;
    canvas.value.height = height;
    drawCover(canvas.value, image);
};

const observer = new ResizeObserver(([entry]) => {
    if (exactSize) {
        const [size] = entry.devicePixelContentBoxSize;

        width = size.inlineSize;
        height = size.blockSize;
    } else {
        width = Math.round(entry.contentRect.width * window.devicePixelRatio);
        height = Math.round(entry.contentRect.height * window.devicePixelRatio);
    }

    draw();
});

async function loadFirst(urls) {
    for (const url of urls) {
        const candidate = new Image();

        candidate.src = url;

        try {
            await candidate.decode();
            return candidate;
        } catch {
            continue;
        }
    }

    return null;
}

onMounted(async () => {
    observer.observe(canvas.value, exactSize ? { box: 'device-pixel-content-box' } : undefined);
    image = await loadFirst(props.urls);
    draw();
});

onBeforeUnmount(() => observer.disconnect());
</script>

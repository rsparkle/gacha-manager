import { computed, onBeforeUnmount, onMounted, onUpdated, ref } from 'vue';

const LINE_HEIGHT = 16;

export function useScrollFade() {
    const el = ref(null);
    const start = ref(false);
    const end = ref(false);

    const update = () => {
        const node = el.value;

        if (!node) return;

        const max = node.scrollWidth - node.clientWidth;

        start.value = node.scrollLeft > 1;
        end.value = node.scrollLeft < max - 1;
    };

    const onWheel = (event) => {
        const node = el.value;

        if (!node || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;

        const before = node.scrollLeft;

        node.scrollLeft += event.deltaY * (event.deltaMode === 1 ? LINE_HEIGHT : 1);

        if (node.scrollLeft !== before) event.preventDefault();
    };

    let observer = null;

    onMounted(() => {
        observer = new ResizeObserver(update);
        observer.observe(el.value);
        update();
    });

    onUpdated(update);

    onBeforeUnmount(() => observer?.disconnect());

    const fadeClass = computed(() => ({ 'scroll-fade-start': start.value, 'scroll-fade-end': end.value }));

    return { el, fadeClass, onScroll: update, onWheel };
}

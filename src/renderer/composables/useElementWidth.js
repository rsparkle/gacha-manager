import { onBeforeUnmount, ref, watch } from 'vue';

export function useElementWidth(target) {
    const width = ref(0);

    const observer = new ResizeObserver(([entry]) => {
        width.value = entry.contentRect.width;
    });

    watch(target, (element, previous) => {
        if (previous) observer.unobserve(previous);
        if (element) observer.observe(element);
    });

    onBeforeUnmount(() => observer.disconnect());

    return width;
}

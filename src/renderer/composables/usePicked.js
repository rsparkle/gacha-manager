import { computed, ref } from 'vue';

export function usePicked(options) {
    const id = ref(null);

    const picked = computed(() => options.value.find((option) => option.id === id.value) ?? options.value[0] ?? null);

    const pickedId = computed({
        get: () => picked.value?.id ?? null,
        set: (next) => {
            id.value = next;
        },
    });

    return { picked, pickedId };
}

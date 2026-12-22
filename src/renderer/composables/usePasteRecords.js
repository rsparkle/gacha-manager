import { onUnmounted, shallowRef, watch } from 'vue';
import { createRecordsSession, parseRecordsPage } from '../../shared/pulls/clipboardRecords.js';

const NOT_RECORDS = {
    tone: 'warn',
    text: "That isn't a records page. Press Ctrl+A and Ctrl+C in game, then paste again",
};

export function usePasteRecords({ active, adapter, knownIds, accountId }) {
    const state = shallowRef(null);
    let session = null;

    const onPaste = (event) => {
        const view = parseRecordsPage(event.clipboardData?.getData('text/plain'));

        if (!view) {
            if (!event.target.closest?.('input[type="text"]')) state.value = { ...state.value, ...NOT_RECORDS };
            return;
        }

        event.preventDefault();
        session ??= createRecordsSession(adapter.value, knownIds.value);
        state.value = session.see(view);
    };

    watch([adapter, knownIds, accountId], () => {
        session = null;
        state.value = null;
    });

    watch(
        active,
        (on) => {
            if (on) document.addEventListener('paste', onPaste);
            else document.removeEventListener('paste', onPaste);
        },
        { immediate: true },
    );

    onUnmounted(() => document.removeEventListener('paste', onPaste));

    return { state, records: () => session?.records() ?? [] };
}
